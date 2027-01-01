-- Add the optional S3 key of the server-generated WebP thumbnail.
ALTER TABLE "photo" ADD COLUMN "thumbKey" TEXT;
