-- CreateEnum
CREATE TYPE "AccountRole" AS ENUM ('USER', 'MODERATOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'BANNED', 'DELETED');

-- CreateEnum
CREATE TYPE "VerificationChannel" AS ENUM ('EMAIL', 'PHONE');

-- CreateEnum
CREATE TYPE "RelationshipMode" AS ENUM ('DATING', 'FRIENDSHIP', 'BOTH');

-- CreateEnum
CREATE TYPE "FaithPreference" AS ENUM ('WITH_FAITH', 'WITHOUT_FAITH');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('WOMAN', 'MAN', 'NON_BINARY', 'PREFER_NOT_TO_SAY');

-- CreateEnum
CREATE TYPE "ConsentType" AS ENUM ('TERMS_OF_SERVICE', 'PRIVACY_POLICY', 'AGE_DECLARATION_18_PLUS', 'SENSITIVE_DATA_FAITH_AND_VALUES', 'AI_SUMMARY_PROCESSING');

-- CreateEnum
CREATE TYPE "DecisionType" AS ENUM ('INTERESTED', 'PASS');

-- CreateEnum
CREATE TYPE "MatchMode" AS ENUM ('DATING', 'FRIENDSHIP');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('ACTIVE', 'UNMATCHED', 'BLOCKED');

-- CreateEnum
CREATE TYPE "QuestionCategory" AS ENUM ('DAILY_LIFE', 'VALUES', 'COMMUNICATION', 'RELATIONSHIP_VISION', 'FAITH_AND_MEANING', 'FUTURE_PLANS');

-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('CHOICE_WITH_NOTE', 'SINGLE_CHOICE', 'OPEN_TEXT');

-- CreateEnum
CREATE TYPE "QuestionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "JourneyStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'UNMATCHED', 'BLOCKED');

-- CreateEnum
CREATE TYPE "TierStatus" AS ENUM ('LOCKED', 'IN_PROGRESS', 'COMPLETED');

-- CreateEnum
CREATE TYPE "SummaryStatus" AS ENUM ('PENDING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "SummarySource" AS ENUM ('AI_EXTERNAL', 'HEURISTIC_FALLBACK');

-- CreateEnum
CREATE TYPE "ReportContextType" AS ENUM ('PROFILE', 'CHAT_MESSAGE', 'JOURNEY_ANSWER');

-- CreateEnum
CREATE TYPE "ReportReason" AS ENUM ('HARASSMENT', 'INAPPROPRIATE_CONTENT', 'UNDERAGE_SUSPECTED', 'SPAM_SCAM', 'HATE_SPEECH', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "ModerationAction" AS ENUM ('NONE', 'WARNING', 'SUSPEND_USER', 'BAN_USER');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "phone_e164" VARCHAR(20),
    "password_hash" VARCHAR(255) NOT NULL,
    "birth_date" DATE NOT NULL,
    "role" "AccountRole" NOT NULL DEFAULT 'USER',
    "status" "AccountStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "email_verified_at" TIMESTAMPTZ(6),
    "phone_verified_at" TIMESTAMPTZ(6),
    "suspended_until" TIMESTAMPTZ(6),
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_codes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "channel" "VerificationChannel" NOT NULL DEFAULT 'EMAIL',
    "target" VARCHAR(320) NOT NULL,
    "code_hash" VARCHAR(255) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_family_id" UUID NOT NULL,
    "token_hash" VARCHAR(255) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "replaced_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_profiles" (
    "user_id" UUID NOT NULL,
    "display_name" VARCHAR(40) NOT NULL,
    "bio" VARCHAR(500),
    "city" VARCHAR(80),
    "country_code" CHAR(2) NOT NULL DEFAULT 'FR',
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "search_radius_km" INTEGER,
    "avatar_url" VARCHAR(512),
    "gender" "Gender" NOT NULL,
    "seeking_genders" "Gender"[] DEFAULT ARRAY[]::"Gender"[],
    "relationship_mode" "RelationshipMode" NOT NULL,
    "faith_preference" "FaithPreference" NOT NULL DEFAULT 'WITHOUT_FAITH',
    "intentions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "values" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "age_range_min" INTEGER NOT NULL DEFAULT 18,
    "age_range_max" INTEGER NOT NULL DEFAULT 99,
    "is_discoverable" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "user_consents" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "consent_type" "ConsentType" NOT NULL,
    "policy_version" VARCHAR(32) NOT NULL,
    "granted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "user_consents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_suggestions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "suggested_user_id" UUID NOT NULL,
    "suggestion_date_utc" DATE NOT NULL,
    "rank" INTEGER NOT NULL,
    "reason_tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_suggestions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_decisions" (
    "id" UUID NOT NULL,
    "from_user_id" UUID NOT NULL,
    "to_user_id" UUID NOT NULL,
    "decision" "DecisionType" NOT NULL,
    "mode" "MatchMode" NOT NULL,
    "decided_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_blocks" (
    "id" UUID NOT NULL,
    "blocker_user_id" UUID NOT NULL,
    "blocked_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matches" (
    "id" UUID NOT NULL,
    "user_low_id" UUID NOT NULL,
    "user_high_id" UUID NOT NULL,
    "effective_mode" "MatchMode" NOT NULL,
    "status" "MatchStatus" NOT NULL DEFAULT 'ACTIVE',
    "matched_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ(6),
    "closed_by_id" UUID,

    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "questions" (
    "id" UUID NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "tier_number" INTEGER NOT NULL,
    "category" "QuestionCategory" NOT NULL,
    "question_type" "QuestionType" NOT NULL,
    "status" "QuestionStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_variants" (
    "id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "faith_mode" "FaithPreference" NOT NULL,
    "prompt_text" VARCHAR(500) NOT NULL,
    "helper_text" VARCHAR(300),

    CONSTRAINT "question_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_options" (
    "id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "option_key" VARCHAR(64) NOT NULL,
    "label" VARCHAR(160) NOT NULL,
    "order_index" INTEGER NOT NULL,

    CONSTRAINT "question_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "duo_journeys" (
    "id" UUID NOT NULL,
    "match_id" UUID NOT NULL,
    "participant_a_id" UUID NOT NULL,
    "participant_b_id" UUID NOT NULL,
    "mode" "MatchMode" NOT NULL,
    "faith_mode" "FaithPreference" NOT NULL,
    "status" "JourneyStatus" NOT NULL DEFAULT 'ACTIVE',
    "current_tier_number" INTEGER NOT NULL DEFAULT 1,
    "total_tiers" INTEGER NOT NULL DEFAULT 5,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "duo_journeys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journey_tier_progress" (
    "id" UUID NOT NULL,
    "journey_id" UUID NOT NULL,
    "tier_number" INTEGER NOT NULL,
    "status" "TierStatus" NOT NULL DEFAULT 'LOCKED',
    "questions_count" INTEGER NOT NULL DEFAULT 5,
    "unlocked_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),

    CONSTRAINT "journey_tier_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journey_questions" (
    "id" UUID NOT NULL,
    "tier_progress_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "order_index" INTEGER NOT NULL,

    CONSTRAINT "journey_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journey_answers" (
    "id" UUID NOT NULL,
    "journey_id" UUID NOT NULL,
    "tier_progress_id" UUID NOT NULL,
    "journey_question_id" UUID NOT NULL,
    "author_user_id" UUID NOT NULL,
    "selected_option_key" VARCHAR(64),
    "text_response" VARCHAR(600),
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "journey_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tier_summaries" (
    "id" UUID NOT NULL,
    "tier_progress_id" UUID NOT NULL,
    "journey_id" UUID NOT NULL,
    "tier_number" INTEGER NOT NULL,
    "status" "SummaryStatus" NOT NULL DEFAULT 'PENDING',
    "source" "SummarySource" NOT NULL DEFAULT 'HEURISTIC_FALLBACK',
    "headline" VARCHAR(120),
    "summary_text" VARCHAR(1000),
    "shared_points" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "topics_to_explore" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "suggested_icebreakers" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "convergence_percentage" INTEGER,
    "failure_reason" VARCHAR(255),
    "generated_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tier_summaries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "id" UUID NOT NULL,
    "match_id" UUID NOT NULL,
    "participant_a_id" UUID NOT NULL,
    "participant_b_id" UUID NOT NULL,
    "is_read_only" BOOLEAN NOT NULL DEFAULT false,
    "last_message_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "sender_id" UUID NOT NULL,
    "body" VARCHAR(2000) NOT NULL,
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "reported_user_id" UUID NOT NULL,
    "context_type" "ReportContextType" NOT NULL,
    "context_id" UUID,
    "reason" "ReportReason" NOT NULL,
    "details" VARCHAR(1000),
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "moderation_action" "ModerationAction",
    "moderator_note" VARCHAR(1000),
    "reviewed_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(6),

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moderation_logs" (
    "id" UUID NOT NULL,
    "report_id" UUID,
    "actor_id" UUID NOT NULL,
    "target_user_id" UUID NOT NULL,
    "action" "ModerationAction" NOT NULL,
    "reason_code" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_e164_key" ON "users"("phone_e164");

-- CreateIndex
CREATE INDEX "users_status_idx" ON "users"("status");

-- CreateIndex
CREATE INDEX "verification_codes_user_id_channel_consumed_at_idx" ON "verification_codes"("user_id", "channel", "consumed_at");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_revoked_at_idx" ON "refresh_tokens"("user_id", "revoked_at");

-- CreateIndex
CREATE INDEX "refresh_tokens_token_family_id_idx" ON "refresh_tokens"("token_family_id");

-- CreateIndex
CREATE INDEX "user_profiles_is_discoverable_relationship_mode_faith_prefe_idx" ON "user_profiles"("is_discoverable", "relationship_mode", "faith_preference", "country_code");

-- CreateIndex
CREATE INDEX "user_consents_user_id_consent_type_revoked_at_idx" ON "user_consents"("user_id", "consent_type", "revoked_at");

-- CreateIndex
CREATE INDEX "daily_suggestions_user_id_suggestion_date_utc_rank_idx" ON "daily_suggestions"("user_id", "suggestion_date_utc", "rank");

-- CreateIndex
CREATE UNIQUE INDEX "daily_suggestions_user_id_suggestion_date_utc_suggested_use_key" ON "daily_suggestions"("user_id", "suggestion_date_utc", "suggested_user_id");

-- CreateIndex
CREATE INDEX "match_decisions_to_user_id_decision_idx" ON "match_decisions"("to_user_id", "decision");

-- CreateIndex
CREATE UNIQUE INDEX "match_decisions_from_user_id_to_user_id_key" ON "match_decisions"("from_user_id", "to_user_id");

-- CreateIndex
CREATE INDEX "user_blocks_blocked_user_id_idx" ON "user_blocks"("blocked_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_blocks_blocker_user_id_blocked_user_id_key" ON "user_blocks"("blocker_user_id", "blocked_user_id");

-- CreateIndex
CREATE INDEX "matches_user_low_id_status_idx" ON "matches"("user_low_id", "status");

-- CreateIndex
CREATE INDEX "matches_user_high_id_status_idx" ON "matches"("user_high_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "matches_user_low_id_user_high_id_key" ON "matches"("user_low_id", "user_high_id");

-- CreateIndex
CREATE UNIQUE INDEX "questions_code_key" ON "questions"("code");

-- CreateIndex
CREATE INDEX "questions_tier_number_status_idx" ON "questions"("tier_number", "status");

-- CreateIndex
CREATE UNIQUE INDEX "question_variants_question_id_faith_mode_key" ON "question_variants"("question_id", "faith_mode");

-- CreateIndex
CREATE INDEX "question_options_variant_id_order_index_idx" ON "question_options"("variant_id", "order_index");

-- CreateIndex
CREATE UNIQUE INDEX "question_options_variant_id_option_key_key" ON "question_options"("variant_id", "option_key");

-- CreateIndex
CREATE UNIQUE INDEX "duo_journeys_match_id_key" ON "duo_journeys"("match_id");

-- CreateIndex
CREATE INDEX "duo_journeys_participant_a_id_status_idx" ON "duo_journeys"("participant_a_id", "status");

-- CreateIndex
CREATE INDEX "duo_journeys_participant_b_id_status_idx" ON "duo_journeys"("participant_b_id", "status");

-- CreateIndex
CREATE INDEX "journey_tier_progress_journey_id_status_idx" ON "journey_tier_progress"("journey_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "journey_tier_progress_journey_id_tier_number_key" ON "journey_tier_progress"("journey_id", "tier_number");

-- CreateIndex
CREATE UNIQUE INDEX "journey_questions_tier_progress_id_order_index_key" ON "journey_questions"("tier_progress_id", "order_index");

-- CreateIndex
CREATE UNIQUE INDEX "journey_questions_tier_progress_id_question_id_key" ON "journey_questions"("tier_progress_id", "question_id");

-- CreateIndex
CREATE INDEX "journey_answers_tier_progress_id_author_user_id_idx" ON "journey_answers"("tier_progress_id", "author_user_id");

-- CreateIndex
CREATE INDEX "journey_answers_journey_id_author_user_id_idx" ON "journey_answers"("journey_id", "author_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "journey_answers_journey_question_id_author_user_id_key" ON "journey_answers"("journey_question_id", "author_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "tier_summaries_tier_progress_id_key" ON "tier_summaries"("tier_progress_id");

-- CreateIndex
CREATE UNIQUE INDEX "tier_summaries_journey_id_tier_number_key" ON "tier_summaries"("journey_id", "tier_number");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_match_id_key" ON "conversations"("match_id");

-- CreateIndex
CREATE INDEX "conversations_participant_a_id_last_message_at_idx" ON "conversations"("participant_a_id", "last_message_at");

-- CreateIndex
CREATE INDEX "conversations_participant_b_id_last_message_at_idx" ON "conversations"("participant_b_id", "last_message_at");

-- CreateIndex
CREATE INDEX "messages_conversation_id_created_at_id_idx" ON "messages"("conversation_id", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "reports_status_created_at_idx" ON "reports"("status", "created_at");

-- CreateIndex
CREATE INDEX "reports_reported_user_id_idx" ON "reports"("reported_user_id");

-- CreateIndex
CREATE INDEX "reports_reporter_id_idx" ON "reports"("reporter_id");

-- CreateIndex
CREATE INDEX "moderation_logs_target_user_id_created_at_idx" ON "moderation_logs"("target_user_id", "created_at");

-- CreateIndex
CREATE INDEX "moderation_logs_report_id_idx" ON "moderation_logs"("report_id");

-- AddForeignKey
ALTER TABLE "verification_codes" ADD CONSTRAINT "verification_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_consents" ADD CONSTRAINT "user_consents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_suggestions" ADD CONSTRAINT "daily_suggestions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_suggestions" ADD CONSTRAINT "daily_suggestions_suggested_user_id_fkey" FOREIGN KEY ("suggested_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_decisions" ADD CONSTRAINT "match_decisions_from_user_id_fkey" FOREIGN KEY ("from_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_decisions" ADD CONSTRAINT "match_decisions_to_user_id_fkey" FOREIGN KEY ("to_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocker_user_id_fkey" FOREIGN KEY ("blocker_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocked_user_id_fkey" FOREIGN KEY ("blocked_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_user_low_id_fkey" FOREIGN KEY ("user_low_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_user_high_id_fkey" FOREIGN KEY ("user_high_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_variants" ADD CONSTRAINT "question_variants_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_options" ADD CONSTRAINT "question_options_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "question_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duo_journeys" ADD CONSTRAINT "duo_journeys_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duo_journeys" ADD CONSTRAINT "duo_journeys_participant_a_id_fkey" FOREIGN KEY ("participant_a_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duo_journeys" ADD CONSTRAINT "duo_journeys_participant_b_id_fkey" FOREIGN KEY ("participant_b_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journey_tier_progress" ADD CONSTRAINT "journey_tier_progress_journey_id_fkey" FOREIGN KEY ("journey_id") REFERENCES "duo_journeys"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journey_questions" ADD CONSTRAINT "journey_questions_tier_progress_id_fkey" FOREIGN KEY ("tier_progress_id") REFERENCES "journey_tier_progress"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journey_questions" ADD CONSTRAINT "journey_questions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journey_answers" ADD CONSTRAINT "journey_answers_journey_id_fkey" FOREIGN KEY ("journey_id") REFERENCES "duo_journeys"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journey_answers" ADD CONSTRAINT "journey_answers_tier_progress_id_fkey" FOREIGN KEY ("tier_progress_id") REFERENCES "journey_tier_progress"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journey_answers" ADD CONSTRAINT "journey_answers_journey_question_id_fkey" FOREIGN KEY ("journey_question_id") REFERENCES "journey_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journey_answers" ADD CONSTRAINT "journey_answers_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tier_summaries" ADD CONSTRAINT "tier_summaries_tier_progress_id_fkey" FOREIGN KEY ("tier_progress_id") REFERENCES "journey_tier_progress"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tier_summaries" ADD CONSTRAINT "tier_summaries_journey_id_fkey" FOREIGN KEY ("journey_id") REFERENCES "duo_journeys"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_participant_a_id_fkey" FOREIGN KEY ("participant_a_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_participant_b_id_fkey" FOREIGN KEY ("participant_b_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reported_user_id_fkey" FOREIGN KEY ("reported_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_logs" ADD CONSTRAINT "moderation_logs_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_logs" ADD CONSTRAINT "moderation_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_logs" ADD CONSTRAINT "moderation_logs_target_user_id_fkey" FOREIGN KEY ("target_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddCheckConstraints (documented in contracts/schema.prisma)
ALTER TABLE "matches" ADD CONSTRAINT "chk_matches_canonical_order" CHECK ("user_low_id" < "user_high_id");
ALTER TABLE "user_blocks" ADD CONSTRAINT "chk_blocks_not_self" CHECK ("blocker_user_id" <> "blocked_user_id");
ALTER TABLE "match_decisions" ADD CONSTRAINT "chk_decisions_not_self" CHECK ("from_user_id" <> "to_user_id");
ALTER TABLE "user_profiles" ADD CONSTRAINT "chk_profile_age_range" CHECK ("age_range_min" >= 18 AND "age_range_max" >= "age_range_min");
ALTER TABLE "user_profiles" ADD CONSTRAINT "chk_profile_search_radius" CHECK ("search_radius_km" IS NULL OR ("search_radius_km" BETWEEN 5 AND 500));
ALTER TABLE "journey_tier_progress" ADD CONSTRAINT "chk_tier_number_range" CHECK ("tier_number" BETWEEN 1 AND 5);
ALTER TABLE "journey_tier_progress" ADD CONSTRAINT "chk_tier_questions_min_5" CHECK ("questions_count" >= 5);
