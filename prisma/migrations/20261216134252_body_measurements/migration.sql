-- CreateEnum
CREATE TYPE "MeasurementType" AS ENUM ('WAIST', 'CHEST', 'HIP', 'NECK', 'BODY_FAT');

-- CreateTable
CREATE TABLE "measurement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "type" "MeasurementType" NOT NULL,
    "value" DECIMAL(6,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "measurement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "measurement_userId_date_idx" ON "measurement"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "measurement_userId_date_type_key" ON "measurement"("userId", "date", "type");

-- AddForeignKey
ALTER TABLE "measurement" ADD CONSTRAINT "measurement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
