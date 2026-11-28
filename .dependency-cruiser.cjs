/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies are forbidden.',
      from: {},
      to: {
        circular: true,
      },
    },
    {
      name: 'domain-must-be-pure',
      severity: 'error',
      comment:
        'ARCHITECTURE.md §4.1: domain/ may only import TypeScript stdlib and src/shared/domain/*. No frameworks or other layers.',
      from: {
        path: '^src/modules/[^/]+/domain/',
      },
      to: {
        pathNot: [
          '^src/modules/[^/]+/domain/',
          '^src/shared/domain/',
        ],
      },
    },
    {
      name: 'domain-no-external-frameworks',
      severity: 'error',
      comment:
        'ARCHITECTURE.md §4.1: domain/ must not import @nestjs/*, @prisma/client, prisma, ioredis, bullmq, socket.io, class-validator, axios.',
      from: {
        path: '^src/modules/[^/]+/domain/',
      },
      to: {
        path: '^node_modules/(@nestjs|@prisma|prisma|ioredis|bullmq|socket\\.io|class-validator|axios)/',
      },
    },
    {
      name: 'application-allowed-imports',
      severity: 'error',
      comment:
        'ARCHITECTURE.md §4.2: application/ may only import ../domain/*, src/shared/domain/*, src/shared/events/*, and pure utilities.',
      from: {
        path: '^src/modules/[^/]+/application/',
      },
      to: {
        path: '^src/',
        pathNot: [
          '^src/modules/[^/]+/(domain|application)/',
          '^src/shared/(domain|events)/',
        ],
      },
    },
    {
      name: 'application-no-framework-imports',
      severity: 'error',
      comment:
        'ARCHITECTURE.md §4.2: application/ must not import @nestjs/*, @prisma/client, prisma, bullmq, socket.io, ioredis.',
      from: {
        path: '^src/modules/[^/]+/application/',
      },
      to: {
        path: '^node_modules/(@nestjs|@prisma|prisma|bullmq|socket\\.io|ioredis)/',
      },
    },
    {
      name: 'presentation-no-prisma-or-infra-adapters',
      severity: 'error',
      comment:
        'ARCHITECTURE.md §4.4: presentation/ must not import infrastructure/prisma/* or PrismaService.',
      from: {
        path: '^src/modules/[^/]+/presentation/',
      },
      to: {
        path: [
          '^src/modules/[^/]+/infrastructure/(prisma|adapters|processors)/',
          '^src/shared/infrastructure/prisma/',
          '^node_modules/@prisma/',
        ],
      },
    },
    {
      name: 'no-cross-module-imports',
      severity: 'error',
      comment:
        'ARCHITECTURE.md §4.5: Modules must be isolated; communicate via IDomainEventBus (src/shared/events/*).',
      from: {
        path: '^src/modules/([^/]+)/',
      },
      to: {
        path: '^src/modules/(?!$1/)[^/]+/',
      },
    },
    {
      name: 'shared-domain-must-be-pure',
      severity: 'error',
      comment: 'src/shared/domain/ must not depend on infrastructure or modules.',
      from: {
        path: '^src/shared/domain/',
      },
      to: {
        path: '^src/(modules|shared/infrastructure)/',
      },
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
    tsPreCompilationDeps: true,
    tsConfig: {
      fileName: 'tsconfig.json',
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },
    reporterOptions: {
      text: {
        highlightFocused: true,
      },
    },
  },
};
