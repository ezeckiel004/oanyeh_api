import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { RedisService } from '../../src/shared/infrastructure/redis/redis.service';

describe('GET /api/v1/health (Integration)', () => {
  let app: INestApplication;
  const prismaMock = {
    ping: jest.fn<Promise<boolean>, []>(),
    onModuleInit: jest.fn(),
    onModuleDestroy: jest.fn(),
  };
  const redisMock = {
    ping: jest.fn<Promise<boolean>, []>(),
    onModuleDestroy: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(RedisService)
      .useValue(redisMock)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns 200 with status ok when database and redis probes are up', async () => {
    prismaMock.ping.mockResolvedValue(true);
    redisMock.ping.mockResolvedValue(true);

    const response = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('X-Request-Id', 'health-check-1')
      .expect(200);

    expect(response.headers['x-request-id']).toBe('health-check-1');
    expect(response.body).toEqual({
      status: 'ok',
      database: 'up',
      redis: 'up',
      timestamp: expect.any(String),
    });
  });

  it('returns 200 with status degraded when a dependency probe is down', async () => {
    prismaMock.ping.mockResolvedValue(true);
    redisMock.ping.mockResolvedValue(false);

    const response = await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    expect(response.body).toEqual({
      status: 'degraded',
      database: 'up',
      redis: 'down',
      timestamp: expect.any(String),
    });
  });

  it('returns 404 ApiErrorResponse with X-Request-Id for unknown route', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/does-not-exist').expect(404);

    expect(response.body).toEqual({
      statusCode: 404,
      errorCode: 'NOT_FOUND',
      message: expect.any(String),
      details: expect.any(Object),
      timestamp: expect.any(String),
      requestId: expect.any(String),
    });
  });
});
