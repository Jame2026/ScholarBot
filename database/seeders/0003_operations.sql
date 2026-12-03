-- Reference data: Telegram channels and feature flags.
--
-- Chat ids are placeholders: staging and production set the real ids through the
-- environment (TELEGRAM_BROADCAST_CHANNEL_ID / TELEGRAM_SUBSCRIBERS_CHANNEL_ID)
-- and an admin action, never through a committed value.

INSERT INTO feature_flags (key, is_enabled, rules) VALUES
    ('auto_publish_lessons', FALSE, '{}'::jsonb),
    ('tutor_streaming', TRUE, '{}'::jsonb),
    ('new_llm_model', FALSE, '{}'::jsonb),
    ('payway_checkout', FALSE, '{}'::jsonb)
ON CONFLICT (key) DO UPDATE
    SET is_enabled = EXCLUDED.is_enabled,
        updated_at = now();
