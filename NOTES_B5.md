# NOTES_B5 — Module `answers` (Soumission & Révélation Différée Côté Serveur — R1 & R2)

## 1. Périmètre & Architecture Clean Architecture

Implémentation du module `src/modules/answers/` dans le worktree `D:\ME\OANYEH\.worktrees\B5-answers` (branche `feat/answers`), en conformité stricte avec les contrats gelés (`ARCHITECTURE.md`, `DOMAIN.md`, `openapi.yaml`, `schema.prisma`, `TASKS.md` fiche B5) :

- **`domain/`** (TypeScript pur, zéro dépendance framework/Prisma/BullMQ) :
  - `entities/answer-types.ts` : types métier (`AnswerJourneyRecord`, `AnswerTierProgressRecord`, `AnswerJourneyQuestionRecord`, `JourneyAnswerRecord`, `TierRevelationBundle`, `TierRevelationLookupData`, etc.).
  - `value-objects/answer-values.vo.ts` : `normalizeUuid` (`.trim().toLowerCase()`), `AnswerTierNumber` (1..5), `AnswerText` (max 600 caractères).
  - `errors/answers.errors.ts` : erreurs typées héritant de `DomainError` (`TIER_LOCKED` 403, `TIER_NOT_REVEALED` 403, `FORBIDDEN` 403, `TIER_ALREADY_COMPLETED` 409, `ALREADY_ANSWERED` 409, `CONFLICT` 409, `NOT_FOUND` 404, `VALIDATION_ERROR` 400).
  - `policies/revelation.policy.ts` : `RevelationPolicy` — surface unique de décision et de projection R1 (`canRevealTier`, `areBothParticipantsCompleted`, `projectTierRevelation`), garde R2 (`canSubmitAnswer`), validation par type de question (`SINGLE_CHOICE`, `CHOICE_WITH_NOTE`, `OPEN_TEXT`), et gestion R3 (`resolveEffectiveFaithMode`, `selectVariant`).
  - `ports/` : `IAnswersRepository`, `IAnswersUnitOfWork`, `ISummaryJobProducer`.
- **`application/`** (aucun import `@nestjs/*`, `@prisma/client`, `bullmq` ou `process.env`) :
  - `dtos/answers.dtos.ts` : contrats purs d'entrée/sortie.
  - `mappers/answers-view.mapper.ts` : `SubmitAnswerOutput` (sans jamais exposer `partnerAnswer`) et `TierRevelationOutput`.
  - `use-cases/submit-answer.use-case.ts` : normalise les UUID, exécute la soumission atomique via `IAnswersUnitOfWork`, puis après commit :
    - Si `justRevealed === true` : enfile le job BullMQ `summary.generate` (`ISummaryJobProducer`) et émet `JourneyTierRevealedEvent`.
    - Sinon : émet uniquement `JourneyPartnerAnsweredEvent` sans aucun contenu de réponse.
  - `use-cases/get-tier-revelation.use-case.ts` : normalise les UUID, charge le bundle via `IAnswersRepository`, vérifie la participation et passe obligatoirement par `RevelationPolicy.projectTierRevelation`.
- **`infrastructure/`** :
  - `answers.tokens.ts` : tokens `Symbol(...)` (`ANSWERS_REPOSITORY`, `ANSWERS_UNIT_OF_WORK`, `SUMMARY_JOB_PRODUCER`).
  - `prisma/prisma-answers.repository.ts` : lecture des parcours, paliers, questions/variantes/options, réponses et consentements foi (R3).
  - `prisma/prisma-answers-unit-of-work.ts` : transaction PostgreSQL avec verrou pessimiste (`SELECT id FROM journey_tier_progress WHERE journey_id = ...::uuid AND tier_number = ... FOR UPDATE`), garde-fou `P2002` -> `ALREADY_ANSWERED`, passage atomique du palier `k` à `COMPLETED`, déblocage atomique du palier `k+1` à `IN_PROGRESS` (ou `DuoJourney` à `COMPLETED` si `k === totalTiers`), et création du `TierSummary` `PENDING`.
  - `adapters/bullmq-summary-job.producer.ts` : enfile `summary.generate` sur la file `summary-generation` (`QUEUE_NAMES.SUMMARY_GENERATION` / `JOB_NAMES.GENERATE_TIER_SUMMARY`) avec `jobId` dédupliqué (`summary__<journeyId>__<tierNumber>`) et journalisation sans PII (`PiiRedactingLogger`).
  - `answers.module.ts` : câblage NestJS via `useFactory`, tokens `Symbol` et `BullModule.registerQueue`.
- **`presentation/`** :
  - `controllers/answers.controller.ts` : routes exactes `POST /api/v1/journeys/:journeyId/tiers/:tierNumber/questions/:journeyQuestionId/answer` (`answers_submitAnswer`, 201) et `GET /api/v1/journeys/:journeyId/tiers/:tierNumber/revelation` (`answers_getTierRevelation`, 200), validation UUID v4 & `tierNumber`, propagation de `X-Request-Id` (`correlationId`).
  - `dtos/submit-answer.request.dto.ts` & `dtos/answers.response.dto.ts` : DTOs `class-validator` et `@ApiProperty` conformes à `openapi.yaml`.

## 2. Garanties R1, R2 & Concurrence

- **R1 (Révélation différée côté serveur)** :
  - `SubmitAnswerResponseDto` et `JourneyPartnerAnsweredEvent` ne contiennent aucun champ de réponse partenaire.
  - `GET /revelation` passe obligatoirement par `RevelationPolicy.projectTierRevelation`, qui lève `403 TIER_NOT_REVEALED` tant que le palier n'est pas `COMPLETED` et que les deux participants n'ont pas répondu à toutes les questions du palier (`>= 5`).
- **R2 (Déblocage séquentiel à deux) & Concurrence** :
  - Soumission sur palier `LOCKED` rejetée (`403 TIER_LOCKED`), sur palier `COMPLETED` rejetée (`409 TIER_ALREADY_COMPLETED`), double soumission sur une même question rejetée (`409 ALREADY_ANSWERED`).
  - Le verrou pessimiste `SELECT ... FOR UPDATE` sur `journey_tier_progress` sérialise les soumissions concurrentes (`Promise.all` de la 5e réponse de A et B) : exactement une seule transition `COMPLETED`, un seul déblocage de palier `k+1`, un seul `TierSummary` `PENDING`, un seul job BullMQ `summary.generate`, et un seul `JourneyTierRevealedEvent`.

## 3. Suite de tests & Vérification (`test/answers/`)

- `revelation.policy.spec.ts` : tests unitaires exhaustifs sur `RevelationPolicy` (`0/5`, `5/5 + 0/5`, `5/5 + 4/5`, `5/5 + 5/5`, utilisateur tiers `403 FORBIDDEN`, `LOCKED`/`COMPLETED`/`ALREADY_ANSWERED`, types de questions, R3, normalisation UUID).
- `answers-use-cases.spec.ts` : tests unitaires `SubmitAnswerUseCase` et `GetTierRevelationUseCase`.
- `answers-adapters.spec.ts` : tests unitaires `PrismaAnswersRepository`, `PrismaAnswersUnitOfWork` (dont `P2002`), `BullMqSummaryJobProducer`, `AnswersController`.
- `answers.integration.spec.ts` : intégration HTTP Supertest sur `AppModule` (R1, R2, palier final 5, et concurrence `Promise.all` avec verrou simulé `FOR UPDATE` sur `InMemoryAnswersPrismaMock`).

Résultats de validation :
- `npx eslint "src/modules/answers/**/*.ts" "test/answers/**/*.ts"` : 0 erreur, 0 warning.
- `npm run depcheck` : 0 violation (246 modules, 916 dépendances analysées).
- `npm run build` : succès (`tsc --noEmit && nest build`).
- `npx jest test/answers --coverage --collectCoverageFrom="src/modules/answers/domain/**/*.ts" --collectCoverageFrom="src/modules/answers/application/**/*.ts"` : 4/4 suites, 26/26 tests passés ; couverture `domain/ + application/` = **99.08 % lignes**, **96.8 % branches** (module complet : **98.23 % lignes**, **95.65 % branches**).
