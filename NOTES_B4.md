# NOTES_B4 — Module `journey` (Paliers 1..5, Min 5 Questions/Palier, Variantes R3)

## 1. Périmètre & Architecture Clean Architecture
Implémentation complète du module `src/modules/journey/` dans le strict respect du graphe de dépendances (`dependency-cruiser` + ESLint) :
- `domain/` : TypeScript pur + `src/shared/domain/*` uniquement (entités/types métier, `TierNumber` VO + `normalizeUuid`, erreurs typées `JourneyNotFoundError`, `MatchNotFoundForJourneyError`, `TierNotFoundError`, `InvalidTierNumberError`, `JourneyParticipantForbiddenError`, `TierLockedError`, `MatchNotActiveForJourneyError`, `InsufficientPublishedQuestionsError`, policies `JourneyFaithModePolicy` et `TierAccessPolicy`, ports abstraits).
- `application/` : Use-cases découplés sans annotation `@nestjs/*` ni import Prisma (`InitializeJourneyUseCase`, `ListMyJourneysUseCase`, `GetJourneyByMatchUseCase`, `GetJourneyDetailUseCase`, `GetTierDetailUseCase`), DTOs applicatifs purs et `JourneyViewMapper`.
- `infrastructure/` : Tokens `Symbol` (`journey.tokens.ts`), câblage `useFactory` (`journey.module.ts`), adaptateurs Prisma (`PrismaJourneyRepository`, `PrismaJourneyQuestionRepository`, `PrismaJourneyProfileReader`, `PrismaJourneyUnitOfWork` avec verrou `SELECT ... FOR UPDATE` sur `matches`), et listener idempotent `MatchCreatedListener` sur `matching.match_created`.
- `presentation/` : `JourneyController` + DTOs `class-validator` / `@ApiProperty` alignés sur `contracts/openapi.yaml`.

## 2. Règles métier vérifiées
- **Routes exactes** :
  - `GET /api/v1/journeys` (`journey_listMyJourneys`)
  - `GET /api/v1/journeys/by-match/{matchId}` (`journey_getJourneyByMatch`, déclarée avant `:journeyId` pour éviter toute collision de routage)
  - `GET /api/v1/journeys/{journeyId}` (`journey_getJourneyDetail`)
  - `GET /api/v1/journeys/{journeyId}/tiers/{tierNumber}` (`journey_getTierDetail`)
- **D1 & D2** : À la réception de `MatchCreatedEvent` (et à la demande idempotente via `GET /api/v1/journeys/by-match/{matchId}` sur un match `ACTIVE`), initialise `DuoJourney` (`totalTiers = 5`, `currentTierNumber = 1`, `status = ACTIVE`) avec palier `1` à `IN_PROGRESS`, paliers `2..5` à `LOCKED`, et `5` `JourneyQuestion` publiées (doubles variantes) par palier (`orderIndex = 1..5`).
- **R3** : `faithMode = WITH_FAITH` uniquement si les deux participants ont `faithPreference === 'WITH_FAITH'` et un consentement actif `SENSITIVE_DATA_FAITH_AND_VALUES` (`revokedAt === null`) ; sinon `WITHOUT_FAITH`. Si un consentement est révoqué en cours de route, les paliers non complétés basculent automatiquement sur la variante `WITHOUT_FAITH` (`INV-R3-03`).
- **R2** : `GET /api/v1/journeys/{journeyId}/tiers/{tierNumber}` retourne `403 TIER_LOCKED` si `tier.status === 'LOCKED'`.
- **R1** : `TierDetailResponse` et `TierQuestionView` n'exposent jamais `partnerAnswer` (même lorsque `isRevealed === true`). Au niveau Prisma également, `PrismaJourneyRepository` ne sélectionne jamais `selectedOptionKey` ni `textResponse` pour les réponses du partenaire (uniquement `journeyQuestionId` pour `partnerHasAnswered` / `partnerAnsweredCount`). Seuls les deux participants peuvent accéder au parcours (`403 FORBIDDEN` sinon).
- **Normalisation UUID** : Tous les identifiants utilisateurs, matchs et parcours passent par `normalizeUuid()` (`.trim().toLowerCase()`).

## 3. Choix techniques & robustesse inter-modules
- `MatchCreatedListener` journalise proprement via `PiiRedactingLogger` sans propager d'exception fatale si la banque de questions n'est pas encore seedée dans un environnement de test isolé d'un autre module (ex. `test/matching` avec son mock Prisma partiel), tandis que `GET /api/v1/journeys/by-match/{matchId}` garantit l'initialisation idempotente à la demande.
- `test/journey/in-memory-journey-prisma.ts` reproduit fidèlement les contrats Prisma utilisés par `journey` pour les tests d'intégration HTTP Supertest complets via `AppModule`.
