'use client';

import { useId, useState } from 'react';

import { Button, Dialog, Field, Textarea } from '@scholarbot/ui';

import { useLocale, useTranslate } from '@admin/i18n/locale-provider';
import { useActionRunner } from '@admin/shared/hooks/use-action-runner';
import type { ActionResult } from '@admin/shared/lib/errors';
import { formatAmountMinor } from '@admin/shared/lib/format';
import { formatMinorAsInput, parseAmountToMinor, toMinorValue, type Currency } from '@admin/shared/lib/money';

export interface ConfirmAmountOptions {
  /** Localized label for the amount input. */
  label: string;
  /** Localized hint (`must be > 0 and ≤ max`). */
  hint: string;
  currency: Currency;
  /** Maximum refundable remainder, in minor units. */
  maxMinor: number;
  /** Prefill (usually the refundable remainder). */
  defaultMinor: number;
}

export interface ReasonPayload {
  reason: string;
  amountMinor?: number;
}

export interface ConfirmReasonDialogProps {
  /** Trigger button label. */
  triggerLabel: string;
  triggerVariant?: 'primary' | 'danger' | 'secondary';
  triggerSize?: 'sm' | 'md';
  title: string;
  description: string;
  /** Localized label for the mandatory reason field. */
  reasonLabel: string;
  reasonPlaceholder?: string;
  /** Minimum reason length; must match the server-side Zod schema. */
  minLength: number;
  confirmLabel: string;
  cancelLabel: string;
  /** Optional amount field (refunds only). */
  amount?: ConfirmAmountOptions;
  /** Result message on success. */
  successMessage: string;
  /** Server Action call; re-validated server-side with the same rules. */
  onConfirm: (input: ReasonPayload, csrfToken: string) => Promise<ActionResult<unknown>>;
  disabled?: boolean;
}

/**
 * Confirm dialog for sensitive admin actions (refund, manual cancel, publish a
 * lesson, dispatch a channel post).
 *
 * FRONTEND_ARCHITECTURE §9.4 requires a confirm dialog **with a reason** for
 * these actions, and the backend writes `audit_logs`. Client-side checks mirror
 * the server Zod schema (min length, positive minor-unit amount) so staff get
 * immediate feedback, but the Server Action re-validates everything: the browser
 * is never trusted.
 */
export function ConfirmReasonDialog({
  triggerLabel,
  triggerVariant = 'danger',
  triggerSize = 'sm',
  title,
  description,
  reasonLabel,
  reasonPlaceholder,
  minLength,
  confirmLabel,
  cancelLabel,
  amount,
  successMessage,
  onConfirm,
  disabled = false,
}: ConfirmReasonDialogProps) {
  const t = useTranslate();
  const locale = useLocale();
  const { pending, run } = useActionRunner();
  const reasonId = useId();
  const amountId = useId();

  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [amountInput, setAmountInput] = useState(() =>
    amount ? formatMinorAsInput(amount.defaultMinor, amount.currency) : '',
  );
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [amountError, setAmountError] = useState<string | undefined>();

  function resetForm() {
    setReason('');
    setAmountInput(amount ? formatMinorAsInput(amount.defaultMinor, amount.currency) : '');
    setReasonError(undefined);
    setAmountError(undefined);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (pending) {
      return;
    }
    setOpen(nextOpen);
    if (!nextOpen) {
      resetForm();
    }
  }

  async function handleConfirm() {
    let hasError = false;
    const trimmedReason = reason.trim();

    if (trimmedReason.length < minLength) {
      setReasonError(t('validation.minLength', { min: minLength }));
      hasError = true;
    } else {
      setReasonError(undefined);
    }

    let amountMinor: number | undefined;
    if (amount) {
      const parsed = parseAmountToMinor(amountInput, amount.currency);
      const max = toMinorValue(amount.maxMinor) ?? 0;
      if (parsed === null || parsed > max) {
        setAmountError(
          t('validation.max', { max: formatAmountMinor(max, amount.currency, locale) }),
        );
        hasError = true;
      } else {
        amountMinor = parsed;
        setAmountError(undefined);
      }
    }

    if (hasError) {
      return;
    }

    const ok = await run((csrfToken) => onConfirm({ reason: trimmedReason, amountMinor }, csrfToken), {
      successTitle: successMessage,
    });
    if (ok) {
      setOpen(false);
      resetForm();
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      trigger={
        <Button variant={triggerVariant} size={triggerSize} disabled={disabled}>
          {triggerLabel}
        </Button>
      }
      title={title}
      description={description}
      closeLabel={cancelLabel}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={() => handleOpenChange(false)} disabled={pending}>
            {cancelLabel}
          </Button>
          <Button variant={triggerVariant} loading={pending} onClick={handleConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {amount ? (
          <Field
            label={amount.label}
            description={amount.hint}
            error={amountError}
            required
            id={amountId}
          >
            <input
              id={amountId}
              name="amount"
              inputMode="decimal"
              value={amountInput}
              onChange={(event) => setAmountInput(event.target.value)}
              className="h-10 w-full rounded-md border border-border-strong px-3 text-sm"
              aria-invalid={amountError ? true : undefined}
            />
          </Field>
        ) : null}

        <Field
          label={reasonLabel}
          description={t('common.reasonHint', { min: minLength })}
          error={reasonError}
          required
          id={reasonId}
        >
          <Textarea
            id={reasonId}
            name="reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={reasonPlaceholder ?? t('common.reasonHint', { min: minLength })}
            rows={3}
            maxLength={500}
            invalid={Boolean(reasonError)}
            aria-invalid={reasonError ? true : undefined}
          />
        </Field>
      </div>
    </Dialog>
  );
}
