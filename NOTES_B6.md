# NOTES_B6 — Module `summary` (Résumé IA par palier — R5, R7, D3, D6)

## Architecture implémentée (`src/modules/summary/`)

- **`domain/`** (TypeScript pur + `src/shared/domain/*` uniquement) :
  - `entities/summary-types.ts` : Types domaine (`TierSummaryRecord`, `SummaryStatus`, `SummarySource`, `SummaryLookupData`, `SummaryGenerationSourceBundle`).
  - `value-objects/summary-values.vo.ts` : `normalizeUuid`, `SummaryTierNumber` (`1..5`), `ConvergencePercentage` (`0..100`), bornes métier alignées sur `schema.prisma`.
  - `errors/summary.errors.ts` : `SummaryValidationError` (`400`), `SummaryJourneyNotFoundError` (`404`), `SummaryTierNotFoundError` (`404`), `SummaryParticipantForbiddenError` (`403 FORBIDDEN`), `SummaryTierNotRevealedError` (`403 TIER_NOT_REVEALED`).
  - `policies/summary-access.policy.ts` : Vérification participant du duo + invariant **R1** (`tier.status === 'COMPLETED'`).
  - `policies/ai-payload-minimizer.ts` : **R7** — Supprime toute PII (`userId`, `displayName`, `email`, `city`, `journeyId`, etc.), remplace les auteurs par `"Participant A"` / `"Participant B"` et masque emails/téléphones éventuels dans les notes libres.
  - `policies/non-judgmental-summary.guard.ts` : **R5 & D3** — Détection insensible à la casse et aux accents de termes moralisateurs/normatifs (ex. `incompatible`, `mauvais choix`, `note de conformité`, `péché`, `échec`, `verdict`, `toxique`, `red flag`, `inapte`, `à fuir`) et validation systématique de `convergencePercentage` (`0..100`).
  - `ports/ai-summary.port.ts` & `ports/summary-repository.port.ts`.
- **`application/`** :
  - `use-cases/get-tier-summary.use-case.ts` : Lecture sécurisée (`403 FORBIDDEN` pour tiers non participant, `403 TIER_NOT_REVEALED` avant complétion).
  - `use-cases/generate-tier-summary.use-case.ts` : Minimisation R7, vérification du consentement `AI_SUMMARY_PROCESSING` des deux participants (repli obligatoire vers `HeuristicSummaryAdapter` si absent), validation R5 avec repli automatique vers `HeuristicSummaryAdapter` en cas de terme interdit ou d'erreur fournisseur, persistance `READY` avec `convergencePercentage`, puis émission de `SummaryReadyEvent` sur `IDomainEventBus` sans PII ni contenu de réponse.
  - `mappers/summary-view.mapper.ts` & `dtos/summary.dtos.ts`.
- **`infrastructure/`** :
  - `summary.tokens.ts` : Tokens `Symbol` (`SUMMARY_REPOSITORY`, `AI_SUMMARY_PORT`, `HEURISTIC_SUMMARY_PORT`).
  - `prisma/prisma-summary.repository.ts` : Lectures Prisma sans PII et `upsert` idempotent sur `tierProgressId`.
  - `adapters/heuristic-summary.adapter.ts` : Adaptateur heuristique local en français (actif par défaut).
  - `adapters/openai-summary.adapter.ts`, `gemini-summary.adapter.ts`, `anthropic-summary.adapter.ts` & `ai-http-response.parser.ts` : Adaptateurs HTTP sélectionnés via `AI_PROVIDER` / `AI_API_KEY` / `AI_MODEL`.
  - `processors/summary-generation.processor.ts` : Worker BullMQ `@Processor('summary-generation')` traitant le job `summary.generate` aligné sur `BullMqSummaryJobProducer`.
  - `summary.module.ts` : Câblage NestJS via `useFactory` et désactivation propre du worker BullMQ lorsque `RedisService.getClient()` est absent/mocké dans les suites de tests HTTP sans Redis.
- **`presentation/`** :
  - `controllers/summary.controller.ts` : `GET /api/v1/journeys/{journeyId}/tiers/{tierNumber}/summary`.
  - `dtos/get-tier-summary.params.dto.ts` & `dtos/tier-summary.response.dto.ts` conformes à `openapi.yaml`.
