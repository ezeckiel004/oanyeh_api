# NOTES_B3 — Module `matching` (Suggestions quotidiennes, Match mutuel, Blocage)

## 1. Architecture Clean Architecture
Le module `src/modules/matching/` respecte strictement l'isolation par couches :
- **`domain/`** : TypeScript pur (`CanonicalUserPair`, `DailyQuotaPolicy`, `MatchCompatibilityPolicy`, erreurs typées en français héritant de `DomainError`, ports abstraits). Aucun import NestJS, Prisma, `process.env` ou d'un autre module.
- **`application/`** : 7 cas d'usage (`GetDailySuggestionsUseCase`, `SubmitDecisionUseCase`, `ListMatchesUseCase`, `UnmatchUseCase`, `ListBlocksUseCase`, `BlockUserUseCase`, `UnblockUserUseCase`), DTOs purs et `PublicPartnerProfileMapper`.
- **`infrastructure/`** : Tokens `Symbol` (`matching.tokens.ts`), adaptateurs Prisma (`PrismaMatchingProfileReader`, `PrismaDailySuggestionRepository`, `PrismaMatchDecisionRepository`, `PrismaMatchRepository`, `PrismaUserBlockRepository`, `PrismaMatchingUnitOfWork`), câblage `MatchingModule` via `useFactory` et injection de `MATCHING_DAILY_SUGGESTION_LIMIT` via `ConfigService`.
- **`presentation/`** : `MatchingController` (`/api/v1/matching/*`) et `BlocksController` (`/api/v1/blocks*`), DTOs `class-validator` + `@ApiProperty` conformes à `contracts/openapi.yaml`, sans dépendance directe à Prisma.

## 2. Règles métier & Décisions d'implémentation
- **Quota quotidien (`DailyQuotaPolicy`)** : limite configurable via `MATCHING_DAILY_SUGGESTION_LIMIT` (défaut `5` par jour UTC), stockée dans `daily_suggestions`. Les suggestions excluent soi-même, les utilisateurs bloqués bidirectionnellement, déjà décidés, déjà matchés et les comptes inactifs/non découvrables.
- **Compatibilité & Localisation (`MatchCompatibilityPolicy`, R3 & D7)** :
  - **R3** : Aucune restriction sur `faithPreference` (`WITH_FAITH` et `WITHOUT_FAITH` peuvent librement se découvrir et matcher).
  - **D7** : Filtrage par `countryCode` (`locationMode=COUNTRY`) par défaut, avec support optionnel `locationMode=RADIUS` + `radiusKm` (`5..500`) par calcul Haversine. Les coordonnées `latitude`/`longitude` ne sont jamais exposées ; seule une distance arrondie `distanceKm` (ou `null`) est calculée.
  - Filtrage mutuel par `relationshipMode` (`DATING` / `FRIENDSHIP` / `BOTH`), `seekingGenders` (en mode `DATING`), et tranches d'âge mutuelles (`>= 18`).
- **Match mutuel atomique & D5 (`SubmitDecisionUseCase`)** :
  - Toute décision hors des suggestions du jour actives est rejetée (`403 FORBIDDEN`).
  - Lors d'un `INTERESTED` mutuel sur le même `MatchMode`, `Match` (`userLowId < userHighId`) et `Conversation` (`isReadOnly = false`, ouverte dès le match — **D5**) sont créés atomiquement dans `PrismaMatchingUnitOfWork`, et `MatchCreatedEvent` est publié sur `IDomainEventBus`.
- **Concurrence & Normalisation UUID (Correctifs Phase 3)** :
  - Normalisation systématique `.trim().toLowerCase()` dans `CanonicalUserPair`, `SubmitDecisionUseCase`, `BlockUserUseCase`, `UnblockUserUseCase`, `UnmatchUseCase` et `PrismaUserBlockRepository`.
  - Verrou pessimiste déterministe `lockUserPair` (`SELECT user_id FROM user_profiles WHERE user_id IN ($1::uuid, $2::uuid) ORDER BY user_id FOR UPDATE`) exécuté dans `PrismaMatchingUnitOfWork` avant les contrôles de quota (`countDecisionsInRange`), de décision réciproque et de création de match sous `READ COMMITTED`.
  - Mise à jour conditionnelle `status: 'ACTIVE'` dans `unmatchAndCloseRelations` (couplée au verrou de paire) pour empêcher qu'un `unmatch` concurrent n'écrase un `BLOCKED` et n'émette un événement obsolète.
- **Unmatch & Blocage (`UnmatchUseCase`, `BlockUserUseCase`)** :
  - `POST /api/v1/matching/matches/{matchId}/unmatch` clôture le `Match` (`UNMATCHED`), le `DuoJourney` (`UNMATCHED`) et la `Conversation` (`isReadOnly = true`), et émet `MatchUnmatchedEvent` (ainsi que `JourneyStatusChangedEvent` si un parcours ouvert est clôturé).
  - `POST /api/v1/blocks` crée `UserBlock`, clôture immédiatement les `Match` (`BLOCKED`), `DuoJourney` (`BLOCKED`) et `Conversation` (`isReadOnly = true`) partagés, et émet `AccountBlockedEvent`. Le blocage cache symétriquement les profils dans les suggestions et matchs.
  - `DELETE /api/v1/blocks/{blockedUserId}` lève le blocage sans réactiver les anciens matchs.

## 3. Contrats
Aucune modification n'a été apportée aux contrats Phase 0 (`contracts/*`), ni à `src/shared/**`, ni aux autres modules.
