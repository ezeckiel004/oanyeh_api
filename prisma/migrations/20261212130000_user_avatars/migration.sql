-- CreateTable
CREATE TABLE IF NOT EXISTS "user_avatars" (
  "user_id" UUID NOT NULL,
  "mime_type" VARCHAR(32) NOT NULL,
  "clear_image_data" BYTEA NOT NULL,
  "blur_medium_data" BYTEA NOT NULL,
  "blur_strong_data" BYTEA NOT NULL,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "user_avatars_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'user_avatars_user_id_fkey'
  ) THEN
    ALTER TABLE "user_avatars"
    ADD CONSTRAINT "user_avatars_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
