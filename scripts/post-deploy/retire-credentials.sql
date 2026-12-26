-- Explicit, one-time cleanup AFTER the new Worker is verified in this environment.
-- This is intentionally outside D1's automatic, pre-deployment migrations.
DROP TABLE IF EXISTS personal_api_keys;
