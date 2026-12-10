-- CreateEnum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'DevicePushPlatform') THEN
    CREATE TYPE "DevicePushPlatform" AS ENUM ('ANDROID', 'IOS', 'WEB');
  END IF;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "device_push_tokens" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "token" VARCHAR(4096) NOT NULL,
  "platform" "DevicePushPlatform" NOT NULL DEFAULT 'ANDROID',
  "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "device_push_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "device_push_tokens_token_key" ON "device_push_tokens"("token");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "device_push_tokens_user_id_idx" ON "device_push_tokens"("user_id");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'device_push_tokens_user_id_fkey'
  ) THEN
    ALTER TABLE "device_push_tokens"
    ADD CONSTRAINT "device_push_tokens_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
