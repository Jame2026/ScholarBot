-- Reference data: plans, prices and entitlements.
--
-- Plans, prices and entitlements are data, not hard-coded constants, and access
-- checks read entitlements rather than plan codes (CONVENTIONS.md §6).
-- Money is integer minor units: USD in cents, KHR in whole riel.

INSERT INTO plans (code, name_km, name_en, tier, is_active) VALUES
    ('free', 'ឥតគិតថ្លៃ',      'Free', 'free', TRUE),
    ('pro',  'ប្រូ',           'Pro',  'pro',  TRUE),
    ('max',  'ម៉ាក់',          'Max',  'max',  TRUE)
ON CONFLICT (code) DO UPDATE
    SET name_km = EXCLUDED.name_km,
        name_en = EXCLUDED.name_en,
        tier = EXCLUDED.tier,
        updated_at = now();

-- Free tier: a small daily quota so the tutor can be tried without paying.
INSERT INTO plan_entitlements (plan_id, key, value)
SELECT id, 'ai_questions_per_day', '3'::jsonb FROM plans WHERE code = 'free'
ON CONFLICT (plan_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

INSERT INTO plan_entitlements (plan_id, key, value)
SELECT id, 'channel_access', 'false'::jsonb FROM plans WHERE code = 'free'
ON CONFLICT (plan_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

INSERT INTO plan_entitlements (plan_id, key, value)
SELECT id, 'lesson_access', '"basic"'::jsonb FROM plans WHERE code = 'free'
ON CONFLICT (plan_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

-- Pro: the everyday student plan.
INSERT INTO plan_entitlements (plan_id, key, value)
SELECT id, 'ai_questions_per_day', '20'::jsonb FROM plans WHERE code = 'pro'
ON CONFLICT (plan_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

INSERT INTO plan_entitlements (plan_id, key, value)
SELECT id, 'channel_access', 'true'::jsonb FROM plans WHERE code = 'pro'
ON CONFLICT (plan_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

INSERT INTO plan_entitlements (plan_id, key, value)
SELECT id, 'lesson_access', '"full"'::jsonb FROM plans WHERE code = 'pro'
ON CONFLICT (plan_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

-- Max: heavy users and exam season.
INSERT INTO plan_entitlements (plan_id, key, value)
SELECT id, 'ai_questions_per_day', '100'::jsonb FROM plans WHERE code = 'max'
ON CONFLICT (plan_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

INSERT INTO plan_entitlements (plan_id, key, value)
SELECT id, 'channel_access', 'true'::jsonb FROM plans WHERE code = 'max'
ON CONFLICT (plan_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

INSERT INTO plan_entitlements (plan_id, key, value)
SELECT id, 'lesson_access', '"full"'::jsonb FROM plans WHERE code = 'max'
ON CONFLICT (plan_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

INSERT INTO plan_entitlements (plan_id, key, value)
SELECT id, 'tutor_priority', 'true'::jsonb FROM plans WHERE code = 'max'
ON CONFLICT (plan_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

-- Prices. The free plan has a zero price so the checkout API can be exercised
-- without a gateway during development.
INSERT INTO plan_prices (plan_id, currency, amount_minor, interval, interval_count, is_active)
SELECT p.id, 'USD', 0, 'month', 1, TRUE FROM plans p
WHERE p.code = 'free'
  AND NOT EXISTS (
      SELECT 1 FROM plan_prices pp WHERE pp.plan_id = p.id AND pp.currency = 'USD' AND pp.interval = 'month'
  );

INSERT INTO plan_prices (plan_id, currency, amount_minor, interval, interval_count, is_active)
SELECT p.id, 'USD', 300, 'month', 1, TRUE FROM plans p
WHERE p.code = 'pro'
  AND NOT EXISTS (
      SELECT 1 FROM plan_prices pp WHERE pp.plan_id = p.id AND pp.currency = 'USD' AND pp.interval = 'month'
  );

INSERT INTO plan_prices (plan_id, currency, amount_minor, interval, interval_count, is_active)
SELECT p.id, 'USD', 800, 'quarter', 1, TRUE FROM plans p
WHERE p.code = 'pro'
  AND NOT EXISTS (
      SELECT 1 FROM plan_prices pp WHERE pp.plan_id = p.id AND pp.currency = 'USD' AND pp.interval = 'quarter'
  );

INSERT INTO plan_prices (plan_id, currency, amount_minor, interval, interval_count, is_active)
SELECT p.id, 'USD', 600, 'month', 1, TRUE FROM plans p
WHERE p.code = 'max'
  AND NOT EXISTS (
      SELECT 1 FROM plan_prices pp WHERE pp.plan_id = p.id AND pp.currency = 'USD' AND pp.interval = 'month'
  );
