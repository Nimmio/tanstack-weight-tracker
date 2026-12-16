-- CreateEnum
CREATE TYPE "GoalType" AS ENUM ('CUT', 'BULK', 'MAINTAIN');

-- CreateEnum
CREATE TYPE "GoalStatus" AS ENUM ('ACTIVE', 'DONE');

-- DropIndex
DROP INDEX "goal_userId_key";

-- AlterTable
ALTER TABLE "goal" ADD COLUMN     "bandKg" DECIMAL(5,2),
ADD COLUMN     "endedAt" TIMESTAMP(3),
ADD COLUMN     "status" "GoalStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "type" "GoalType" NOT NULL DEFAULT 'CUT';

-- CreateIndex
CREATE INDEX "goal_userId_status_idx" ON "goal"("userId", "status");

-- Existing goals are backfilled as ACTIVE CUT phases by the column defaults above.
-- Enforce at most one active goal per user.
CREATE UNIQUE INDEX "goal_one_active_per_user" ON "goal"("userId") WHERE "status" = 'ACTIVE';
