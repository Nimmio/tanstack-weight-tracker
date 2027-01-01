-- Add the browser's IANA timezone to user settings so weekly summaries can be
-- scheduled without relying on a reminder settings row.
ALTER TABLE "user_settings" ADD COLUMN "timezone" TEXT;
