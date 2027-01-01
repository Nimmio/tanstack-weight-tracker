-- Let users show or hide the optional parts of the app.
ALTER TABLE "user_settings"
  ADD COLUMN "showMeasurements" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "showBmi" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "showStreak" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "showWeekSummary" BOOLEAN NOT NULL DEFAULT true;

-- Measurements are off by default, but must not disappear for users who have some.
UPDATE "user_settings" SET "showMeasurements" = true
WHERE "userId" IN (SELECT "userId" FROM "measurement");
