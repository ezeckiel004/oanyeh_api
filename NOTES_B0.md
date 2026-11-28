# NOTES_B0 — Socle Backend NestJS

## Périmètre livré
- Initialisation du projet NestJS TypeScript strict (`strict: true`, `noImplicitAny: true`, `strictNullChecks: true`).
- Configuration qualité & architecture : ESLint strict (`.eslintrc.cjs`, `no-console: error`, `@typescript-eslint/no-explicit-any: error`), Prettier (`.prettierrc`), `dependency-cruiser` (`.dependency-cruiser.cjs`) appliquant les règles Clean Architecture (`ARCHITECTURE.md §4`).
- Conteneurs & environnement : `Dockerfile`, `docker-compose.yml` (`postgres`, `redis`, `mailpit`, `api`, `worker`), `.env.example`, `.gitignore`.
- Contrats figés copiés sans modification depuis `contracts/` :
  - `docs/openapi.yaml`
  - `prisma/schema.prisma`
- Migration SQL initiale `prisma/migrations/0001_init/migration.sql` générée via `prisma migrate diff` et complétée par les 7 contraintes `CHECK` SQL documentées dans `schema.prisma`.
- Seed idempotent `prisma/seed.ts` avec 25 questions publiées (5 par palier `1..5`), chacune dotée de ses variantes `WITH_FAITH` et `WITHOUT_FAITH` (R3).
- Socle `src/shared/**` :
  - `env.schema.ts` (validation Zod au démarrage, R7)
  - Domaine partagé (`BaseEntity`, `DomainError` et sous-classes, `DomainEvent`, pagination, ports `IClock`, `IDomainEventBus`, `IIdGenerator`)
  - Événements inter-modules (`account.events.ts`, `chat.events.ts`, `journey.events.ts`, `matching.events.ts`, `summary.events.ts`)
  - `PiiRedactingLogger` (R7), `GlobalExceptionFilter` (`ApiErrorResponse`), `RequestIdMiddleware` (`X-Request-Id`), `JwtAccessGuard`, `RolesGuard`, `PrismaModule`/`PrismaService`, `RedisModule`/`RedisService`, `HealthModule` (`GET /api/v1/health`).
- 9 modules pré-câblés (`auth`, `profiles`, `matching`, `journey`, `answers`, `summary`, `chat`, `safety`, `admin`) avec stubs `@Module({})` dans `src/modules/<mod>/infrastructure/<mod>.module.ts` et `AppModule` (`EventEmitterModule`, `BullModule`, guards/filter globaux).
- Helpers de tests (`test/helpers/jwt.helper.ts`, `factories.ts`, `db-cleaner.ts`) et tests unitaires/intégration (`PiiRedactingLogger`, `GlobalExceptionFilter`, `JwtAccessGuard`/`RolesGuard`, `GET /api/v1/health`).

## Note environnement local
- Docker n'étant pas présent dans le `PATH` sur cette machine, la migration SQL a été générée via `npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script` + ajout des 7 contraintes `CHECK`, et les tests d'intégration `GET /api/v1/health` utilisent des sondes mockées (`PrismaService` / `RedisService`) pour tourner sans Docker en CI.
