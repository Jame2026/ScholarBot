-- Billing: plans, prices, entitlements, subscriptions and their append-only
-- event log. Only billing.Service writes subscriptions.status.

CREATE TABLE plans (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code       TEXT        NOT NULL UNIQUE,
    name_km    TEXT        NOT NULL,
    name_en    TEXT        NOT NULL,
    tier       TEXT        NOT NULL,
    is_active  BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT plans_code_not_blank CHECK (length(btrim(code)) > 0)
);

CREATE TABLE plan_prices (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    plan_id        BIGINT      NOT NULL REFERENCES plans (id) ON DELETE CASCADE,
    currency       TEXT        NOT NULL,
    amount_minor   BIGINT      NOT NULL,
    interval       TEXT        NOT NULL,
    interval_count INTEGER     NOT NULL DEFAULT 1,
    is_active      BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT plan_prices_currency_valid CHECK (currency IN ('USD', 'KHR')),
    CONSTRAINT plan_prices_interval_valid CHECK (interval IN ('month', 'quarter', 'year')),
    CONSTRAINT plan_prices_amount_non_negative CHECK (amount_minor >= 0),
    CONSTRAINT plan_prices_interval_count_positive CHECK (interval_count > 0)
);

CREATE INDEX plan_prices_plan_id_idx ON plan_prices (plan_id);
CREATE INDEX plan_prices_active_idx ON plan_prices (plan_id, currency) WHERE is_active;

CREATE TABLE plan_entitlements (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    plan_id    BIGINT      NOT NULL REFERENCES plans (id) ON DELETE CASCADE,
    key        TEXT        NOT NULL,
    value      JSONB       NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT plan_entitlements_unique_key UNIQUE (plan_id, key)
);

CREATE INDEX plan_entitlements_plan_id_idx ON plan_entitlements (plan_id);

CREATE TABLE coupons (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code            TEXT        NOT NULL UNIQUE,
    discount_type   TEXT        NOT NULL,
    discount_value  BIGINT      NOT NULL,
    valid_from      TIMESTAMPTZ NOT NULL DEFAULT now(),
    valid_to        TIMESTAMPTZ NULL,
    max_redemptions INTEGER     NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT coupons_discount_type_valid CHECK (discount_type IN ('percent', 'amount')),
    CONSTRAINT coupons_discount_value_positive CHECK (discount_value > 0),
    CONSTRAINT coupons_validity_order CHECK (valid_to IS NULL OR valid_to > valid_from)
);

CREATE TABLE subscriptions (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id            TEXT        NOT NULL UNIQUE,
    user_id              BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    plan_id              BIGINT      NOT NULL REFERENCES plans (id) ON DELETE RESTRICT,
    plan_price_id        BIGINT      NOT NULL REFERENCES plan_prices (id) ON DELETE RESTRICT,
    status               TEXT        NOT NULL DEFAULT 'pending',
    current_period_start TIMESTAMPTZ NULL,
    current_period_end   TIMESTAMPTZ NULL,
    cancel_at_period_end BOOLEAN     NOT NULL DEFAULT FALSE,
    canceled_at          TIMESTAMPTZ NULL,
    grace_until          TIMESTAMPTZ NULL,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT subscriptions_status_valid CHECK (status IN ('pending', 'active', 'past_due', 'canceled', 'expired')),
    CONSTRAINT subscriptions_period_order CHECK (
        current_period_start IS NULL OR current_period_end IS NULL OR current_period_end > current_period_start
    )
);

CREATE INDEX subscriptions_user_id_idx ON subscriptions (user_id);
CREATE INDEX subscriptions_plan_id_idx ON subscriptions (plan_id);
CREATE INDEX subscriptions_plan_price_id_idx ON subscriptions (plan_price_id);
CREATE INDEX subscriptions_period_end_idx ON subscriptions (status, current_period_end);

-- A student may hold at most one live subscription. Expired and canceled rows
-- are retained for history.
CREATE UNIQUE INDEX subscriptions_one_live_per_user
    ON subscriptions (user_id)
    WHERE status IN ('pending', 'active', 'past_due');

CREATE TABLE subscription_events (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    subscription_id BIGINT      NOT NULL REFERENCES subscriptions (id) ON DELETE CASCADE,
    type            TEXT        NOT NULL,
    from_status     TEXT        NULL,
    to_status       TEXT        NOT NULL,
    reason          TEXT        NULL,
    payload         JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX subscription_events_subscription_id_idx ON subscription_events (subscription_id, created_at DESC);

CREATE TABLE coupon_redemptions (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    coupon_id       BIGINT      NOT NULL REFERENCES coupons (id) ON DELETE RESTRICT,
    user_id         BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    subscription_id BIGINT      NULL REFERENCES subscriptions (id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX coupon_redemptions_coupon_id_idx ON coupon_redemptions (coupon_id);
CREATE INDEX coupon_redemptions_user_id_idx ON coupon_redemptions (user_id);
