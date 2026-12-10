-- CreateTable
CREATE TABLE "pending_upload" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "s3Key" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_upload_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pending_upload_s3Key_key" ON "pending_upload"("s3Key");

-- CreateIndex
CREATE INDEX "pending_upload_userId_expiresAt_idx" ON "pending_upload"("userId", "expiresAt");

-- AddForeignKey
ALTER TABLE "pending_upload" ADD CONSTRAINT "pending_upload_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
