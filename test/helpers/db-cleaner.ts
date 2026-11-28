import { PrismaClient } from '@prisma/client';

const TABLES_TO_CLEAN = [
  'moderation_logs',
  'reports',
  'messages',
  'conversations',
  'tier_summaries',
  'journey_answers',
  'journey_questions',
  'journey_tier_progress',
  'duo_journeys',
  'matches',
  'user_blocks',
  'match_decisions',
  'daily_suggestions',
  'user_consents',
  'user_profiles',
  'refresh_tokens',
  'verification_codes',
  'users',
];

export async function cleanTestDatabase(prisma: PrismaClient): Promise<void> {
  const joined = TABLES_TO_CLEAN.map((t) => `"${t}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${joined} RESTART IDENTITY CASCADE;`);
}
