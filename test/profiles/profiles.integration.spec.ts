import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AccountRole, AccountStatus, ConsentType } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { EnvConfig } from '../../src/shared/config/env.schema';
import { CLOCK_PORT, IClock } from '../../src/shared/domain/ports/clock.port';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { RedisService } from '../../src/shared/infrastructure/redis/redis.service';
import { createTestAccessToken } from '../helpers/jwt.helper';
import { InMemoryProfilesPrismaMock } from './in-memory-profiles-prisma';

describe('Profiles Module HTTP Integration (/api/v1/profile/*)', () => {
  let app: INestApplication;
  let jwtSecret: string;
  const prismaMock = new InMemoryProfilesPrismaMock();
  const fixedNow = new Date('2026-11-28T12:00:00.000Z');
  const fixedClock: IClock = {
    now: () => new Date(fixedNow.getTime()),
    todayUtcDateString: () => '2026-11-28',
  };
  const redisMock = {
    ping: jest.fn().mockResolvedValue(true),
    onModuleDestroy: jest.fn(),
  };

  const USER_ID = '22222222-2222-4222-8222-222222222222';
  const USER_EMAIL = 'sarah@exemple.fr';

  function getAuthHeader(status: AccountStatus = AccountStatus.ACTIVE): string {
    const token = createTestAccessToken(
      {
        sub: USER_ID,
        email: USER_EMAIL,
        role: AccountRole.USER,
        status,
      },
      jwtSecret,
    );
    return `Bearer ${token}`;
  }

  function seedActiveUserWithMandatoryConsents(): void {
    prismaMock.seedUser({
      id: USER_ID,
      email: USER_EMAIL,
      birthDate: new Date('1996-05-14T00:00:00.000Z'),
      role: AccountRole.USER,
      status: AccountStatus.ACTIVE,
    });

    const mandatory: ConsentType[] = [
      'TERMS_OF_SERVICE',
      'PRIVACY_POLICY',
      'AGE_DECLARATION_18_PLUS',
    ];
    mandatory.forEach((consentType, idx) => {
      prismaMock.seedConsent({
        id: `consent-init-${idx}`,
        userId: USER_ID,
        consentType,
        policyVersion: '2026-11',
        grantedAt: new Date('2026-11-20T10:00:00.000Z'),
        revokedAt: null,
      });
    });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(RedisService)
      .useValue(redisMock)
      .overrideProvider(CLOCK_PORT)
      .useValue(fixedClock)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: {
          enableImplicitConversion: true,
        },
      }),
    );
    await app.init();
    const configService = app.get<ConfigService<EnvConfig, true>>(ConfigService);
    jwtSecret = configService.get('JWT_ACCESS_SECRET', { infer: true });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    prismaMock.reset();
    jest.clearAllMocks();
  });

  it('returns French reference data when authenticated and 401 otherwise', async () => {
    await request(app.getHttpServer()).get('/api/v1/profile/reference-data').expect(401);

    const res = await request(app.getHttpServer())
      .get('/api/v1/profile/reference-data')
      .set('Authorization', getAuthHeader())
      .expect(200);

    expect(res.body.values).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'HONESTY', label: expect.any(String) }),
        expect.objectContaining({ key: 'KINDNESS', label: expect.any(String) }),
      ]),
    );
    expect(res.body.intentions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'SERIOUS_RELATIONSHIP', label: expect.any(String) }),
      ]),
    );
  });

  it('supports profile creation & update cycle, computes age from birthDate without exposing birthDate or lat/lng (D7)', async () => {
    seedActiveUserWithMandatoryConsents();

    // Not created yet -> 404
    await request(app.getHttpServer())
      .get('/api/v1/profile/me')
      .set('Authorization', getAuthHeader())
      .expect(404);

    // Create profile without coordinates
    const createRes = await request(app.getHttpServer())
      .put('/api/v1/profile/me')
      .set('Authorization', getAuthHeader())
      .send({
        displayName: 'Sarah',
        bio: 'Passionnée de lecture et de nature.',
        city: 'Lyon',
        countryCode: 'fr',
        gender: 'WOMAN',
        seekingGenders: ['MAN'],
        relationshipMode: 'DATING',
        faithPreference: 'WITHOUT_FAITH',
        intentions: ['SERIOUS_RELATIONSHIP'],
        values: ['HONESTY', 'KINDNESS'],
        ageRangeMin: 25,
        ageRangeMax: 38,
      })
      .expect(200);

    expect(createRes.body).toEqual({
      userId: USER_ID,
      displayName: 'Sarah',
      bio: 'Passionnée de lecture et de nature.',
      city: 'Lyon',
      countryCode: 'FR',
      hasCoordinates: false,
      searchRadiusKm: null,
      avatarUrl: null,
      age: 30, // 1996-05-14 vs 2026-11-28
      gender: 'WOMAN',
      seekingGenders: ['MAN'],
      relationshipMode: 'DATING',
      faithPreference: 'WITHOUT_FAITH',
      intentions: ['SERIOUS_RELATIONSHIP'],
      values: ['HONESTY', 'KINDNESS'],
      ageRangeMin: 25,
      ageRangeMax: 38,
      isDiscoverable: true,
      updatedAt: expect.any(String),
    });
    expect(createRes.body.birthDate).toBeUndefined();
    expect(createRes.body.latitude).toBeUndefined();
    expect(createRes.body.longitude).toBeUndefined();

    // Update profile with optional coordinates & searchRadiusKm (D7)
    const updateRes = await request(app.getHttpServer())
      .put('/api/v1/profile/me')
      .set('Authorization', getAuthHeader())
      .send({
        displayName: 'Sarah L.',
        bio: 'Toujours partante pour un bon café.',
        city: 'Annecy',
        countryCode: 'FR',
        latitude: 45.8992,
        longitude: 6.1294,
        searchRadiusKm: 50,
        gender: 'WOMAN',
        seekingGenders: ['MAN', 'NON_BINARY'],
        relationshipMode: 'BOTH',
        faithPreference: 'WITHOUT_FAITH',
        intentions: ['SERIOUS_RELATIONSHIP', 'DEEP_FRIENDSHIP'],
        values: ['HONESTY', 'KINDNESS', 'RESPECT'],
        ageRangeMin: 26,
        ageRangeMax: 40,
        isDiscoverable: true,
      })
      .expect(200);

    expect(updateRes.body.displayName).toBe('Sarah L.');
    expect(updateRes.body.city).toBe('Annecy');
    expect(updateRes.body.relationshipMode).toBe('BOTH');
    expect(updateRes.body.hasCoordinates).toBe(true);
    expect(updateRes.body.searchRadiusKm).toBe(50);
    expect(updateRes.body.latitude).toBeUndefined();
    expect(updateRes.body.longitude).toBeUndefined();
    expect(updateRes.body.birthDate).toBeUndefined();

    // GET /me returns the updated profile
    const getRes = await request(app.getHttpServer())
      .get('/api/v1/profile/me')
      .set('Authorization', getAuthHeader())
      .expect(200);

    expect(getRes.body.displayName).toBe('Sarah L.');
    expect(getRes.body.hasCoordinates).toBe(true);
    expect(getRes.body.age).toBe(30);
  });

  it('rejects WITH_FAITH with 403 CONSENT_REQUIRED when spiritual consent is missing, then allows after grant, and resets to WITHOUT_FAITH on revocation without disabling isDiscoverable (R3 & R4)', async () => {
    seedActiveUserWithMandatoryConsents();

    // 1. Try setting WITH_FAITH without SENSITIVE_DATA_FAITH_AND_VALUES -> 403 CONSENT_REQUIRED
    const blockedRes = await request(app.getHttpServer())
      .put('/api/v1/profile/me')
      .set('Authorization', getAuthHeader())
      .send({
        displayName: 'Sarah',
        gender: 'WOMAN',
        relationshipMode: 'DATING',
        faithPreference: 'WITH_FAITH',
        intentions: ['SERIOUS_RELATIONSHIP'],
        values: ['HONESTY'],
      })
      .expect(403);

    expect(blockedRes.body).toEqual({
      statusCode: 403,
      errorCode: 'CONSENT_REQUIRED',
      message: expect.any(String),
      details: { requiredConsent: 'SENSITIVE_DATA_FAITH_AND_VALUES' },
      timestamp: expect.any(String),
      requestId: expect.any(String),
    });

    // 2. Grant SENSITIVE_DATA_FAITH_AND_VALUES
    const grantRes = await request(app.getHttpServer())
      .post('/api/v1/profile/consents')
      .set('Authorization', getAuthHeader())
      .send({
        consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
        policyVersion: '2026-11',
        granted: true,
      })
      .expect(200);

    expect(grantRes.body).toEqual({
      consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
      policyVersion: '2026-11',
      granted: true,
      grantedAt: expect.any(String),
      revokedAt: null,
    });

    // 3. Upsert with WITH_FAITH now succeeds
    const withFaithRes = await request(app.getHttpServer())
      .put('/api/v1/profile/me')
      .set('Authorization', getAuthHeader())
      .send({
        displayName: 'Sarah',
        gender: 'WOMAN',
        relationshipMode: 'DATING',
        faithPreference: 'WITH_FAITH',
        intentions: ['SERIOUS_RELATIONSHIP'],
        values: ['HONESTY', 'SPIRITUALITY'],
        isDiscoverable: true,
      })
      .expect(200);

    expect(withFaithRes.body.faithPreference).toBe('WITH_FAITH');
    expect(withFaithRes.body.isDiscoverable).toBe(true);

    // 4. Revoke SENSITIVE_DATA_FAITH_AND_VALUES -> faithPreference resets to WITHOUT_FAITH, isDiscoverable remains true
    const revokeRes = await request(app.getHttpServer())
      .post('/api/v1/profile/consents')
      .set('Authorization', getAuthHeader())
      .send({
        consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
        policyVersion: '2026-11',
        granted: false,
      })
      .expect(200);

    expect(revokeRes.body.consentType).toBe('SENSITIVE_DATA_FAITH_AND_VALUES');
    expect(revokeRes.body.granted).toBe(false);
    expect(revokeRes.body.revokedAt).toEqual(expect.any(String));

    const profileAfterRevoke = await request(app.getHttpServer())
      .get('/api/v1/profile/me')
      .set('Authorization', getAuthHeader())
      .expect(200);

    expect(profileAfterRevoke.body.faithPreference).toBe('WITHOUT_FAITH');
    expect(profileAfterRevoke.body.isDiscoverable).toBe(true);

    // 5. Consent list reflects current state of all recorded consents
    const consentsList = await request(app.getHttpServer())
      .get('/api/v1/profile/consents')
      .set('Authorization', getAuthHeader())
      .expect(200);

    expect(consentsList.body.items).toHaveLength(4);
    const faithConsent = consentsList.body.items.find(
      (c: { consentType: string }) => c.consentType === 'SENSITIVE_DATA_FAITH_AND_VALUES',
    );
    expect(faithConsent.granted).toBe(false);
  });

  it('keeps isDiscoverable false unless all mandatory consents are active, and disables it when one is revoked', async () => {
    // Seed user WITHOUT mandatory consents
    prismaMock.seedUser({
      id: USER_ID,
      email: USER_EMAIL,
      birthDate: new Date('1996-05-14T00:00:00.000Z'),
      role: AccountRole.USER,
      status: AccountStatus.ACTIVE,
    });
    prismaMock.seedConsent({
      id: 'c-tos',
      userId: USER_ID,
      consentType: 'TERMS_OF_SERVICE',
      policyVersion: '2026-11',
      grantedAt: new Date('2026-11-20T10:00:00.000Z'),
      revokedAt: null,
    });

    // Attempt to enable isDiscoverable without PRIVACY_POLICY & AGE_DECLARATION_18_PLUS -> stays false
    const incompleteRes = await request(app.getHttpServer())
      .put('/api/v1/profile/me')
      .set('Authorization', getAuthHeader())
      .send({
        displayName: 'Sarah',
        gender: 'WOMAN',
        relationshipMode: 'FRIENDSHIP',
        faithPreference: 'WITHOUT_FAITH',
        intentions: ['DEEP_FRIENDSHIP'],
        values: ['KINDNESS'],
        isDiscoverable: true,
      })
      .expect(200);

    expect(incompleteRes.body.isDiscoverable).toBe(false);

    // Grant remaining mandatory consents
    await request(app.getHttpServer())
      .post('/api/v1/profile/consents')
      .set('Authorization', getAuthHeader())
      .send({ consentType: 'PRIVACY_POLICY', policyVersion: '2026-11', granted: true })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/profile/consents')
      .set('Authorization', getAuthHeader())
      .send({ consentType: 'AGE_DECLARATION_18_PLUS', policyVersion: '2026-11', granted: true })
      .expect(200);

    // Now isDiscoverable becomes true
    const discoverableRes = await request(app.getHttpServer())
      .put('/api/v1/profile/me')
      .set('Authorization', getAuthHeader())
      .send({
        displayName: 'Sarah',
        gender: 'WOMAN',
        relationshipMode: 'FRIENDSHIP',
        faithPreference: 'WITHOUT_FAITH',
        intentions: ['DEEP_FRIENDSHIP'],
        values: ['KINDNESS'],
        isDiscoverable: true,
      })
      .expect(200);

    expect(discoverableRes.body.isDiscoverable).toBe(true);

    // Revoking PRIVACY_POLICY automatically turns isDiscoverable to false
    await request(app.getHttpServer())
      .post('/api/v1/profile/consents')
      .set('Authorization', getAuthHeader())
      .send({ consentType: 'PRIVACY_POLICY', policyVersion: '2026-11', granted: false })
      .expect(200);

    const afterMandatoryRevoke = await request(app.getHttpServer())
      .get('/api/v1/profile/me')
      .set('Authorization', getAuthHeader())
      .expect(200);

    expect(afterMandatoryRevoke.body.isDiscoverable).toBe(false);
  });

  it('rejects invalid payloads (underage range, partial coordinates, unknown reference keys)', async () => {
    seedActiveUserWithMandatoryConsents();

    // ageRangeMin < 18
    await request(app.getHttpServer())
      .put('/api/v1/profile/me')
      .set('Authorization', getAuthHeader())
      .send({
        displayName: 'Sarah',
        gender: 'WOMAN',
        relationshipMode: 'DATING',
        faithPreference: 'WITHOUT_FAITH',
        intentions: ['SERIOUS_RELATIONSHIP'],
        values: ['HONESTY'],
        ageRangeMin: 17,
        ageRangeMax: 30,
      })
      .expect(400);

    // latitude without longitude
    const partialCoords = await request(app.getHttpServer())
      .put('/api/v1/profile/me')
      .set('Authorization', getAuthHeader())
      .send({
        displayName: 'Sarah',
        gender: 'WOMAN',
        relationshipMode: 'DATING',
        faithPreference: 'WITHOUT_FAITH',
        intentions: ['SERIOUS_RELATIONSHIP'],
        values: ['HONESTY'],
        latitude: 45.76,
      })
      .expect(400);
    expect(partialCoords.body.errorCode).toBe('VALIDATION_ERROR');

    // unknown value key
    const unknownValue = await request(app.getHttpServer())
      .put('/api/v1/profile/me')
      .set('Authorization', getAuthHeader())
      .send({
        displayName: 'Sarah',
        gender: 'WOMAN',
        relationshipMode: 'DATING',
        faithPreference: 'WITHOUT_FAITH',
        intentions: ['SERIOUS_RELATIONSHIP'],
        values: ['NOT_IN_CATALOG'],
      })
      .expect(400);
    expect(unknownValue.body.errorCode).toBe('VALIDATION_ERROR');
  });

  it('rejects string booleans on granted and isDiscoverable with 400 VALIDATION_ERROR', async () => {
    seedActiveUserWithMandatoryConsents();

    const invalidGranted = await request(app.getHttpServer())
      .post('/api/v1/profile/consents')
      .set('Authorization', getAuthHeader())
      .send({
        consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
        policyVersion: '2026-11',
        granted: 'false',
      })
      .expect(400);
    expect(invalidGranted.body.errorCode).toBe('VALIDATION_ERROR');

    const invalidDiscoverable = await request(app.getHttpServer())
      .put('/api/v1/profile/me')
      .set('Authorization', getAuthHeader())
      .send({
        displayName: 'Sarah',
        gender: 'WOMAN',
        relationshipMode: 'DATING',
        faithPreference: 'WITHOUT_FAITH',
        intentions: ['SERIOUS_RELATIONSHIP'],
        values: ['HONESTY'],
        isDiscoverable: 'false',
      })
      .expect(400);
    expect(invalidDiscoverable.body.errorCode).toBe('VALIDATION_ERROR');
  });
});
