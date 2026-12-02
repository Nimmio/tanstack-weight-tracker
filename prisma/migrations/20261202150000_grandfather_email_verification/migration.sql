-- Existing accounts were created before email verification was required. Keep
-- them usable and require verification only for accounts created afterwards.
UPDATE "user" SET "emailVerified" = true WHERE "emailVerified" = false;
