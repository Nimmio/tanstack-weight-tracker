-- CreateTable
CREATE TABLE "weight_entry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "weightKg" DECIMAL(5,2) NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "weight_entry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "weight_entry_userId_date_idx" ON "weight_entry"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "weight_entry_userId_date_key" ON "weight_entry"("userId", "date");

-- AddForeignKey
ALTER TABLE "weight_entry" ADD CONSTRAINT "weight_entry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
