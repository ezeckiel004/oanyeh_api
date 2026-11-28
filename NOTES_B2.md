# NOTES_B2 — Module `profiles`

## Périmètre livré
- **Couche `domain/`** (TypeScript pur, zéro import framework ou Prisma) :
  - Entités & types : `UserProfile`, `ProfileConsent`, `ProfileUserAccount`, `Gender`, `RelationshipMode`, `FaithPreference`, `ConsentType`, `AccountStatus`
  - Objets-valeurs : `DisplayName` (2..40 car.), `CountryCode` (ISO 3166-1 alpha-2), `AgeRange` (18..99, min <= max), `GeoLocation` (paire `latitude`/`longitude`, `searchRadiusKm` 5..500 km)
  - Référentiel français : `PROFILE_REFERENCE_VALUES` (12 valeurs dont `HONESTY`, `KINDNESS`) et `PROFILE_REFERENCE_INTENTIONS` (6 intentions dont `SERIOUS_RELATIONSHIP`)
  - Politique métier `ProfilePolicy` :
    - Calcul de l'âge en années UTC (`calculateAgeInYearsUtc`) sans jamais exposer `birthDate`
    - **R3 & R4** : `assertCanUseFaithPreference` bloque `WITH_FAITH` avec `403 CONSENT_REQUIRED` (`FaithConsentRequiredError`) sans consentement actif `SENSITIVE_DATA_FAITH_AND_VALUES`
    - **R4** : `resolveDiscoverable` n'autorise `isDiscoverable = true` que si le compte est `ACTIVE` et que les 3 consentements obligatoires (`TERMS_OF_SERVICE`, `PRIVACY_POLICY`, `AGE_DECLARATION_18_PLUS`) sont actifs
    - Validation des intentions (1..3), valeurs (1..5), genres recherchés et tranche d'âge (>= 18)
  - Ports abstraits : `IUserProfileRepository`, `IProfileConsentRepository`, `IProfileUserReader`, `IProfilesUnitOfWork`
- **Couche `application/`** (zéro import `@nestjs/*` ou Prisma) :
  - 5 cas d'usage : `GetReferenceDataUseCase`, `GetMyProfileUseCase`, `UpsertMyProfileUseCase`, `ListConsentsUseCase`, `RecordConsentUseCase`
  - Mapper `ProfileMapper` garantissant que `MyProfileOutput` n'expose jamais `birthDate`, `latitude` ni `longitude` (uniquement `age` et `hasCoordinates` — **D7**)
  - Révocation transactionnelle dans `RecordConsentUseCase` :
    - Révoquer `SENSITIVE_DATA_FAITH_AND_VALUES` repasse automatiquement `faithPreference` à `WITHOUT_FAITH` sans désactiver `isDiscoverable` ni bloquer l'accès (**R3**)
    - Révoquer un consentement obligatoire (`TERMS_OF_SERVICE`, `PRIVACY_POLICY`, `AGE_DECLARATION_18_PLUS`) repasse automatiquement `isDiscoverable` à `false` (**R4**)
- **Couche `infrastructure/`** :
  - Tokens `Symbol` (`profiles.tokens.ts`) et câblage `ProfilesModule` via `useFactory`
  - Adaptateurs Prisma : `PrismaUserProfileRepository`, `PrismaProfileConsentRepository`, `PrismaProfileUserReader`, `PrismaProfilesUnitOfWork`
- **Couche `presentation/`** :
  - `ProfilesController` implémentant exactement les 5 endpoints `/api/v1/profile/reference-data`, `/api/v1/profile/me` (`GET`, `PUT`), `/api/v1/profile/consents` (`GET`, `POST` avec `200 OK`)
  - DTOs `class-validator` + `@ApiProperty` Swagger conformes à `contracts/openapi.yaml` avec messages d'erreur en français

## Hypothèses & choix techniques
- **Référentiel valeurs & intentions** : `contracts/schema.prisma` stocke `intentions` et `values` en `String[]` sur `user_profiles` sans tables SQL `ReferenceIntention`/`ReferenceValue`. Le référentiel français est donc défini dans le domaine (`profile-reference-data.ts`) en alignement avec `test/helpers/factories.ts` (`SERIOUS_RELATIONSHIP`, `HONESTY`, `KINDNESS`), et validé lors de `PUT /api/v1/profile/me`.
- **Historique versionné des consentements (`user_consents`)** : lors d'un octroi (`granted: true`), les éventuels consentements actifs précédents du même type sont marqués `revokedAt = now` avant création d'un nouvel enregistrement ; `GET /api/v1/profile/consents` restitue l'état courant dédupliqué par `consentType`.
- **Tests d'intégration sans Postgres local** : `test/profiles/profiles.integration.spec.ts` exécute la pile HTTP NestJS complète (`AppModule`, `ValidationPipe`, `JwtAccessGuard`, `GlobalExceptionFilter`, `RequestIdMiddleware`) via Supertest avec `InMemoryProfilesPrismaMock`.

## Points à vérifier lors de l'intégration (Phase 4 / Docker Compose)
- Vérifier `PrismaProfilesUnitOfWork` et les requêtes `updateMany` / `upsert` sur `user_profiles` et `user_consents` contre PostgreSQL 16 (contraintes SQL `chk_profile_age_range` et `chk_profile_search_radius`).
- Aligner les clés de `PROFILE_REFERENCE_VALUES` et `PROFILE_REFERENCE_INTENTIONS` avec les écrans Flutter `F2` lors de l'intégration front/back.
