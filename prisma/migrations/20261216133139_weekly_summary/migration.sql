-- AlterTable
ALTER TABLE "user_settings" ADD COLUMN     "lastSummarySentOn" TIMESTAMP(3),
ADD COLUMN     "weeklySummary" BOOLEAN NOT NULL DEFAULT false;
