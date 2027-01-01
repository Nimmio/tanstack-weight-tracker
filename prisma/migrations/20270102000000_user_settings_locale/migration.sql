-- Add the persisted UI/email language preference to user settings.
ALTER TABLE "user_settings" ADD COLUMN "locale" TEXT NOT NULL DEFAULT 'en';
