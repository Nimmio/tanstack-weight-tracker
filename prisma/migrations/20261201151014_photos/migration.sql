-- CreateTable
CREATE TABLE "photo" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "s3Key" TEXT NOT NULL,
    "takenOn" DATE NOT NULL,
    "weightEntryId" TEXT,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "photo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "photo_s3Key_key" ON "photo"("s3Key");

-- CreateIndex
CREATE INDEX "photo_userId_takenOn_idx" ON "photo"("userId", "takenOn");

-- AddForeignKey
ALTER TABLE "photo" ADD CONSTRAINT "photo_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photo" ADD CONSTRAINT "photo_weightEntryId_fkey" FOREIGN KEY ("weightEntryId") REFERENCES "weight_entry"("id") ON DELETE SET NULL ON UPDATE CASCADE;
