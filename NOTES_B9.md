# NOTES B9 — Module `admin` (Back-Office Questions R3 & Modération Signalements)

## Architecture implémentée (`src/modules/admin/`)
Le module respecte strictement la Clean Architecture imposée par `ARCHITECTURE.md` :

- **`domain/`** (TypeScript pur, zéro dépendance framework/Prisma) :
  - `entities/admin.types.ts` : types et snapshots métier (`AdminQuestionRecord`, `AdminQuestionVariantRecord`, `AdminReportRecord`, `AdminReportDetailRecord`, `AdminModerationLogRecord`).
  - `errors/admin.errors.ts` : erreurs typées héritant de `DomainError` (`QuestionNotFoundError`, `QuestionCodeAlreadyExistsError`, `InvalidQuestionVariantError`, `ReportNotFoundError`, `ReportAlreadyFinalizedError`, `InvalidModerationActionError`, `TargetUserNotFoundError`, `CannotModerateDeletedAccountError`).
  - `policies/question-dual-variant.policy.ts` : règle **R3** (`QuestionDualVariantPolicy`) + normalisation UUID (`.trim().toLowerCase()`) et code.
  - `policies/moderation-action.policy.ts` : règles de transition de signalement, validation durée de suspension (`1..365` jours), interdiction de modérer un compte `DELETED` (`SUSPEND_USER`/`BAN_USER`) ou de rétrograder un compte `BANNED` vers `SUSPENDED`, déclenchement révocation tokens & clôture relations.
  - `ports/` : `IAdminQuestionRepository`, `IAdminReportRepository`, `IAdminUnitOfWork`.

- **`application/`** :
  - `dtos/admin.dtos.ts` & `mappers/admin.mapper.ts`.
  - `use-cases/` : `ListQuestionsUseCase`, `CreateQuestionUseCase`, `UpdateQuestionUseCase`, `UpdateQuestionStatusUseCase`, `ListReportsUseCase`, `GetReportDetailUseCase`, `ResolveReportUseCase`.

- **`infrastructure/`** :
  - `admin.tokens.ts` (`ADMIN_QUESTION_REPOSITORY`, `ADMIN_REPORT_REPOSITORY`, `ADMIN_UNIT_OF_WORK`).
  - `prisma/` : `PrismaAdminQuestionRepository`, `PrismaAdminReportRepository`, `PrismaAdminUnitOfWork`.
  - `admin.module.ts` : câblage complet via `useFactory` et tokens `Symbol`.

- **`presentation/`** :
  - `controllers/admin-questions.controller.ts` : `@Roles('ADMIN')`, routes `/api/v1/admin/questions*`.
  - `controllers/admin-reports.controller.ts` : `@Roles('MODERATOR', 'ADMIN')`, routes `/api/v1/admin/reports*`.
  - `dtos/` : DTOs `class-validator` + `@ApiProperty` Swagger conformes à `contracts/openapi.yaml`.

## Garanties R1, R3, RBAC et Modération
1. **RBAC strict** : `AdminQuestionsController` requiert `ADMIN` uniquement (`USER` et `MODERATOR` reçoivent `403 FORBIDDEN`). `AdminReportsController` requiert `MODERATOR` ou `ADMIN` (`USER` reçoit `403 FORBIDDEN`).
2. **R3 (Doubles variantes obligatoires)** : création, mise à jour de variantes/type et passage au statut `PUBLISHED` refusés (`400 VALIDATION_ERROR`) si l'une des deux variantes `WITH_FAITH` ou `WITHOUT_FAITH` manque ou est invalide (`OPEN_TEXT` sans options ; `SINGLE_CHOICE`/`CHOICE_WITH_NOTE` avec >= 2 options uniques).
3. **R1 (Étanchéité signalements)** : `GET /api/v1/admin/reports/{reportId}` ne résout que le `reportedSnippet` exact ciblé (`PROFILE`, `CHAT_MESSAGE` unique, ou `JOURNEY_ANSWER` unique dont le palier est `COMPLETED`), sans jamais lire ou exposer d'autres réponses.
4. **Modération atomique & traçabilité** : `PATCH /api/v1/admin/reports/{reportId}` exécute dans une transaction Prisma (`PrismaAdminUnitOfWork`) une mise à jour conditionnelle atomique du `Report` (`updateMany` sur `status IN ('OPEN', 'IN_REVIEW')` rejetant toute double résolution concurrente en `409 CONFLICT`), la création d'un `ModerationLog` immuable, l'application de `SUSPEND_USER` ou `BAN_USER` (désactivation `isDiscoverable`, révocation des `RefreshToken` actifs, et clôture des `Match`/`DuoJourney`/`Conversation` si `BAN_USER`) puis publie `AccountStatusChangedEvent` sur `IDomainEventBus`.
5. **Validation DTO stricte & normalisation UUID** : `AdminUpdateQuestionRequestDto` rejette tout `null` explicite sur les champs non nullables (`400 VALIDATION_ERROR`) via `@ValidateIf((_obj, value) => value !== undefined)`, et tous les identifiants UUID reçus sont normalisés avec `.trim().toLowerCase()`.

## Vérifications
- Tests unitaires : `test/admin/question-dual-variant.policy.spec.ts`, `test/admin/moderation-action.policy.spec.ts`, `test/admin/admin-use-cases.spec.ts`.
- Tests d'intégration HTTP Supertest : `test/admin/admin.integration.spec.ts` avec `InMemoryAdminPrismaMock`.
- Validé avec `eslint`, `depcheck` (`dependency-cruiser`), `tsc --noEmit && nest build`, et `jest test/admin --coverage`.
