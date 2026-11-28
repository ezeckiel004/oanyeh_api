# NOTES_B8 — Module `safety` (Signalement, Export RGPD, Suppression de compte)

## Périmètre livré
- `src/modules/safety/domain/`
  - `entities/safety.types.ts` : types métier purs (sans dépendance Prisma ou NestJS).
  - `errors/safety.errors.ts` : erreurs typées en français (`SelfReportNotAllowedError`, `JourneyAnswerNotRevealedForReportError` -> `403 TIER_NOT_REVEALED`, `InvalidDeleteConfirmationError`, `InvalidCurrentPasswordError`, etc.).
  - `policies/report-context.policy.ts` : validation pure du contexte de signalement (`PROFILE`, `CHAT_MESSAGE`, `JOURNEY_ANSWER`) avec blocage strict **R1** avant toute vérification d'auteur lorsque le palier n'est pas `COMPLETED`.
  - `policies/account-anonymizer.ts` : validation de la confirmation `"SUPPRIMER"` et génération des données anonymisées RGPD (**R4**) pour `users` et `user_profiles`.
  - `ports/` : ports abstraits (`ISafetyReportRepository`, `ISafetyDataExportRepository`, `ISafetyAccountRepository`, `ISafetyUnitOfWork`, `IPasswordVerifierPort`).
- `src/modules/safety/application/`
  - `dtos/safety.dtos.ts` & `mappers/safety-export.mapper.ts`
  - `use-cases/create-report.use-case.ts` : création du signalement, blocage optionnel (`alsoBlock`, défaut `true`) avec fermeture atomique de `Match`, `DuoJourney` et `Conversation`, et publication de `AccountBlockedEvent`.
  - `use-cases/export-my-data.use-case.ts` : export RGPD JSON (`account`, `profile`, `consents`, `ownAnswers`, `ownMessages`) filtré strictement sur l'appelant (**R1 + R4**).
  - `use-cases/delete-account.use-case.ts` : vérification du mot de passe courant + `"SUPPRIMER"`, révocation des `RefreshToken`, suppression de `VerificationCode`/`UserConsent`/`DailySuggestion`, anonymisation `users`/`user_profiles`, passage à `DELETED`, fermeture des relations actives et publication de `AccountDeletedEvent`.
- `src/modules/safety/infrastructure/`
  - `safety.tokens.ts`, `safety.module.ts` (câblage via `useFactory` et tokens `Symbol`).
  - `adapters/scrypt-password-verifier.adapter.ts` : vérificateur `scrypt` local autonome (zéro import cross-module depuis `auth`), compatible avec le format `$scrypt$N=...,r=...,p=...$...` de `B1`.
  - `prisma/` : `PrismaSafetyReportRepository`, `PrismaSafetyDataExportRepository`, `PrismaSafetyAccountRepository`, `PrismaSafetyUnitOfWork`.
- `src/modules/safety/presentation/`
  - `controllers/safety.controller.ts` : `POST /api/v1/safety/reports`, `GET /api/v1/safety/account/export`, `POST /api/v1/safety/account/delete`.
  - `dtos/` : DTOs `class-validator` + `@ApiProperty` Swagger conformes à `contracts/openapi.yaml`.

## Tests
- Unitaires : `test/safety/report-context.policy.spec.ts`, `test/safety/account-anonymizer.spec.ts`.
- Intégration HTTP Supertest : `test/safety/safety.integration.spec.ts` avec `InMemorySafetyPrismaMock` (`test/safety/in-memory-safety-prisma.ts`) sur le module complet `AppModule` (`AuthModule` + `SafetyModule` + `EventEmitter2`).

## Décisions / Hypothèses
- Conformément à l'isolation inter-modules (`ARCHITECTURE.md` §4.5), `safety` ne importe rien de `src/modules/auth/*` et implémente son propre `ScryptPasswordVerifierAdapter` compatible avec les hashes `scrypt` générés par `auth`.
- L'export RGPD (`GET /api/v1/safety/account/export`) applique `hasCoordinates` sans exposer `latitude`/`longitude`, conformément au schéma `MyProfileResponse` de `contracts/openapi.yaml`.
- Aucune modification n'a été apportée aux contrats ni aux fichiers hors périmètre `B8`.
