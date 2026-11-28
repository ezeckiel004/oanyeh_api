# NOTES_B1 — Module `auth`

## Périmètre livré
- **Couche `domain/`** (TypeScript pur, zéro import framework ou Prisma) :
  - Entités : `UserAccount`, `RefreshSession`, `VerificationCode`, `UserConsent`
  - Objets-valeurs : `Email`, `PhoneNumber`, `BirthDate`, `OtpCode`
  - Politiques métier : `AgePolicy` (majorité 18+ stricte en UTC — R4), `OtpPolicy` (TTL 15 min, max 5 tentatives, fenêtre de renvoi 15 min / 5 demandes)
  - Erreurs typées héritant de `DomainError` (`UnderageNotAllowedError` -> `403 UNDERAGE_NOT_ALLOWED`, `EmailAlreadyExistsError` -> `409 EMAIL_ALREADY_EXISTS`, `RefreshTokenReusedError` -> `401 REFRESH_TOKEN_REUSED`, etc.) avec messages en français
  - Ports abstraits : repositories, `IAuthUnitOfWork`, `IPasswordHasherPort`, `ITokenServicePort`, `IOtpCodeGeneratorPort`, `IOtpEmailSenderPort`
- **Couche `application/`** (zéro import `@nestjs/*` ou Prisma) :
  - 8 cas d'usage (`RegisterUseCase`, `VerifyContactUseCase`, `ResendVerificationUseCase`, `LoginUseCase`, `RefreshSessionUseCase`, `LogoutUseCase`, `LogoutAllUseCase`, `GetMeUseCase`)
  - DTOs applicatifs et mapper `AuthUserMapper`
  - Règle **R4** : enregistrement atomique à l'inscription des 3 consentements initiaux (`TERMS_OF_SERVICE`, `PRIVACY_POLICY`, `AGE_DECLARATION_18_PLUS`)
  - Règles **D4 & D6** : OTP email obligatoire (téléphone `phoneE164` optionnel sans SMS OTP), code hashé via HMAC-SHA256, expiration 15 min, max 5 tentatives
  - Rotation stricte des refresh tokens par `tokenFamilyId` : détection de réutilisation (y compris sur requête concurrente) révoquant toute la famille en dehors de la transaction annulée et retournant `401 REFRESH_TOKEN_REUSED`
- **Couche `infrastructure/`** :
  - Tokens `Symbol` (`auth.tokens.ts`) et câblage `AuthModule` par `useFactory`
  - Adaptateurs Prisma (`PrismaUserAccountRepository`, `PrismaRefreshSessionRepository`, `PrismaVerificationCodeRepository`, `PrismaUserConsentRepository`, `PrismaAuthUnitOfWork`)
  - `ScryptPasswordHasherAdapter` (`crypto.scrypt` + `timingSafeEqual`)
  - `JwtTokenServiceAdapter` (JWT access/refresh signés via `@nestjs/jwt` + SHA-256 pour `tokenHash`)
  - `CryptoOtpCodeGeneratorAdapter` (`crypto.randomInt` + HMAC-SHA256 + `timingSafeEqual`)
  - `SmtpOtpEmailSenderAdapter` (client SMTP léger sans dépendance externe compatible Mailpit `localhost:1025`, conforme **R7** : jamais d'OTP ni d'e-mail en clair dans les logs)
- **Couche `presentation/`** :
  - `AuthController` implémentant exactement les 8 routes `/api/v1/auth/*` de `contracts/openapi.yaml`
  - DTOs `class-validator` + `@ApiProperty` Swagger avec messages d'erreur en français

## Hypothèses & choix techniques
- **Hachage des mots de passe & client SMTP sans modification de `package.json`** : `package.json` étant gelé hors périmètre B1 et ne contenant ni `argon2`/`bcrypt` ni `nodemailer`, le module utilise les primitives natives Node.js (`crypto.scrypt` avec sel aléatoire 16 octets pour les mots de passe, `net`/`tls` pour l'envoi SMTP vers Mailpit). Ces adaptateurs sont isolés derrière `IPasswordHasherPort` et `IOtpEmailSenderPort` et peuvent être remplacés à tout moment sans toucher au domaine ni à l'application.
- **Tests d'intégration sans base Postgres locale** : `test/auth/auth.integration.spec.ts` exécute la pile HTTP NestJS complète (`AppModule`, `ValidationPipe`, `JwtAccessGuard`, `GlobalExceptionFilter`, `RequestIdMiddleware`) via Supertest avec un mock en mémoire fidèle de `PrismaService` (`InMemoryAuthPrismaMock`) et un espion sur `OTP_EMAIL_SENDER_PORT`.

## Points à vérifier lors de l'intégration (Phase 4 / Docker Compose)
- Tester `SmtpOtpEmailSenderAdapter` en réel contre le conteneur `mailpit` (`SMTP_HOST=mailpit`, `SMTP_PORT=1025`) et `PrismaAuthUnitOfWork` contre PostgreSQL 16.
- Vérifier que les codes OTP de `ResendVerificationUseCase` respectent bien le quota souhaité en production (actuellement 5 renvois par fenêtre de 15 minutes par utilisateur).
- Note Windows (`core.autocrlf=true`) : les fichiers du socle B0 préexistants (`prisma/seed.ts`, `src/shared/**`, `test/shared/**`) ayant été extraits en CRLF dans le worktree par Git alors que Prettier attend LF, `npm run lint` global signale `prettier/prettier (Delete \r)` uniquement sur ces fichiers B0 hors périmètre. Tous les fichiers B1 (`src/modules/auth/**/*.ts`, `test/auth/**/*.ts`) passent ESLint + Prettier avec 0 erreur et 0 avertissement.

