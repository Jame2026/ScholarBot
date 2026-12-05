-- Payments: orders (intent), payments (gateway attempts), raw webhook events for
-- idempotency, and refunds. Provider references and event ids are unique so
-- retried webhooks can never double-apply.

CREATE TABLE orders (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id       TEXT        NOT NULL UNIQUE,
    user_id         BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    subscription_id BIGINT      NULL REFERENCES subscriptions (id) ON DELETE SET NULL,
    plan_price_id   BIGINT      NOT NULL REFERENCES plan_prices (id) ON DELETE RESTRICT,
    coupon_id       BIGINT      NULL REFERENCES coupons (id) ON DELETE SET NULL,
    currency        TEXT        NOT NULL,
    amount_minor    BIGINT      NOT NULL,
    status          TEXT        NOT NULL DEFAULT 'created',
    expires_at      TIMESTAMPTZ NOT NULL,
    -- Clients may retry a checkout POST; the key makes that safe.
    idempotency_key TEXT        NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT orders_currency_valid CHECK (currency IN ('USD', 'KHR')),
    CONSTRAINT orders_amount_non_negative CHECK (amount_minor >= 0),
    CONSTRAINT orders_status_valid CHECK (status IN ('created', 'awaiting_payment', 'paid', 'failed', 'expired', 'refunded'))
);

CREATE INDEX orders_user_id_idx ON orders (user_id);
CREATE INDEX orders_subscription_id_idx ON orders (subscription_id);
CREATE INDEX orders_plan_price_id_idx ON orders (plan_price_id);
CREATE INDEX orders_coupon_id_idx ON orders (coupon_id);
CREATE INDEX orders_status_expires_at_idx ON orders (status, expires_at);
CREATE UNIQUE INDEX orders_user_idempotency_key_idx
    ON orders (user_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE TABLE payments (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id     BIGINT      NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    provider     TEXT        NOT NULL,
    provider_ref TEXT        NOT NULL,
    method       TEXT        NULL,
    currency     TEXT        NOT NULL,
    amount_minor BIGINT      NOT NULL,
    status       TEXT        NOT NULL DEFAULT 'pending',
    paid_at      TIMESTAMPTZ NULL,
    raw_response JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT payments_currency_valid CHECK (currency IN ('USD', 'KHR')),
    CONSTRAINT payments_amount_non_negative CHECK (amount_minor >= 0),
    CONSTRAINT payments_status_valid CHECK (status IN ('pending', 'paid', 'failed', 'refunded')),
    CONSTRAINT payments_provider_ref_unique UNIQUE (provider, provider_ref)
);

CREATE INDEX payments_order_id_idx ON payments (order_id);
CREATE INDEX payments_status_idx ON payments (status);

CREATE TABLE payment_webhook_events (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    provider        TEXT        NOT NULL,
    event_id        TEXT        NOT NULL,
    signature_valid BOOLEAN     NOT NULL,
    payload         JSONB       NOT NULL,
    received_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at    TIMESTAMPTZ NULL,
    process_status  TEXT        NOT NULL DEFAULT 'pending',
    error           TEXT        NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT payment_webhook_events_status_valid CHECK (process_status IN ('pending', 'processing', 'processed', 'failed', 'ignored')),
    CONSTRAINT payment_webhook_events_unique_event UNIQUE (provider, event_id)
);

CREATE INDEX payment_webhook_events_status_idx ON payment_webhook_events (process_status, received_at);

CREATE TABLE refunds (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    payment_id   BIGINT      NOT NULL REFERENCES payments (id) ON DELETE RESTRICT,
    amount_minor BIGINT      NOT NULL,
    reason       TEXT        NOT NULL,
    status       TEXT        NOT NULL DEFAULT 'pending',
    provider_ref TEXT        NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT refunds_amount_positive CHECK (amount_minor > 0),
    CONSTRAINT refunds_status_valid CHECK (status IN ('pending', 'succeeded', 'failed'))
);

CREATE INDEX refunds_payment_id_idx ON refunds (payment_id);
