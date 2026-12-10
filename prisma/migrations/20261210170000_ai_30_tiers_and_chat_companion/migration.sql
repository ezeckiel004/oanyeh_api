-- CreateEnum
CREATE TYPE "MessageSenderType" AS ENUM ('USER', 'AI_COMPANION');

-- AlterEnum
ALTER TYPE "QuestionCategory" ADD VALUE IF NOT EXISTS 'HUMOR_AND_FUN';
ALTER TYPE "QuestionCategory" ADD VALUE IF NOT EXISTS 'SCENARIOS_AND_DILEMMAS';

-- AlterTable: questions
ALTER TABLE "questions" ADD COLUMN "is_ai_generated" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "questions" ADD COLUMN "duo_journey_id" UUID;
CREATE INDEX "questions_tier_number_status_duo_journey_id_idx" ON "questions"("tier_number", "status", "duo_journey_id");

-- AlterTable: duo_journeys
ALTER TABLE "duo_journeys" ALTER COLUMN "total_tiers" SET DEFAULT 30;

-- AlterTable: journey_tier_progress
ALTER TABLE "journey_tier_progress" ALTER COLUMN "questions_count" SET DEFAULT 10;
ALTER TABLE "journey_tier_progress" ADD COLUMN "is_ai_generated" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "journey_tier_progress" DROP CONSTRAINT IF EXISTS "chk_tier_number_range";
ALTER TABLE "journey_tier_progress" ADD CONSTRAINT "chk_tier_number_range" CHECK ("tier_number" BETWEEN 1 AND 30);

-- AlterTable: conversations
ALTER TABLE "conversations" ADD COLUMN "ai_companion_enabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "conversations" ADD COLUMN "last_ai_message_at" TIMESTAMPTZ(6);

-- AlterTable: messages
ALTER TABLE "messages" ALTER COLUMN "sender_id" DROP NOT NULL;
ALTER TABLE "messages" ADD COLUMN "sender_type" "MessageSenderType" NOT NULL DEFAULT 'USER';
