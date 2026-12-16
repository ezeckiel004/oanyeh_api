-- Add Cloudflare R2 media metadata columns on messages
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'MessageMediaType') THEN
    CREATE TYPE "MessageMediaType" AS ENUM ('TEXT', 'IMAGE', 'AUDIO', 'VIDEO');
  END IF;
END $$;

ALTER TABLE "messages"
ADD COLUMN IF NOT EXISTS "media_type" "MessageMediaType" NOT NULL DEFAULT 'TEXT',
ADD COLUMN IF NOT EXISTS "media_key" VARCHAR(512),
ADD COLUMN IF NOT EXISTS "media_mime_type" VARCHAR(128),
ADD COLUMN IF NOT EXISTS "media_size_bytes" INTEGER,
ADD COLUMN IF NOT EXISTS "media_duration_ms" INTEGER;
