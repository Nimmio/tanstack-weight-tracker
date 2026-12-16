-- CreateEnum
CREATE TYPE "PhotoAngle" AS ENUM ('FRONT', 'SIDE', 'BACK');

-- AlterTable
ALTER TABLE "photo" ADD COLUMN     "angle" "PhotoAngle",
ADD COLUMN     "note" TEXT;
