import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import {
  IOtpEmailSenderPort,
  SendOtpEmailInput,
} from '../../src/modules/auth/domain/ports/otp-email-sender.port';
import { OTP_EMAIL_SENDER_PORT } from '../../src/modules/auth/infrastructure/auth.tokens';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { RedisService } from '../../src/shared/infrastructure/redis/redis.service';
import { InMemoryAuthPrismaMock } from './in-memory-auth-prisma';

describe('Auth Module HTTP Integration (/api/v1/auth/*)', () => {
  let app: INestApplication;
  const prismaMock = new InMemoryAuthPrismaMock();
  const sentEmails: SendOtpEmailInput[] = [];
  const otpEmailSenderMock: IOtpEmailSenderPort = {
    sendOtpEmail: jest.fn(async (input: SendOtpEmailInput) => {
      sentEmails.push(input);
    }),
  };
  const redisMock = {
    ping: jest.fn().mockResolvedValue(true),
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
      .overrideProvider(OTP_EMAIL_SENDER_PORT)
      .useValue(otpEmailSenderMock)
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
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    prismaMock.reset();
    sentEmails.length = 0;
    jest.clearAllMocks();
  });

  async function registerAndVerifyUser(
    email = 'sarah@exemple.fr',
    password = 'MotDePasseTresSur2026!',
  ): Promise<{ accessToken: string; refreshToken: string; userId: string }> {
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email,
        phoneE164: '+33612345678',
        password,
        birthDate: '1997-05-14',
        acceptedTermsVersion: '2026-11',
        acceptedPrivacyVersion: '2026-11',
      })
      .expect(201);

    const otp = sentEmails[sentEmails.length - 1].code;

    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-contact')
      .send({
        email,
        channel: 'EMAIL',
        code: otp,
      })
      .expect(200);

    return {
      accessToken: verifyRes.body.accessToken as string,
      refreshToken: verifyRes.body.refreshToken as string,
      userId: regRes.body.userId as string,
    };
  }

  it('blocks underage registration (< 18) with 403 UNDERAGE_NOT_ALLOWED (R4)', async () => {
    const now = new Date();
    const underageYear = now.getUTCFullYear() - 17;
    const underageBirthDate = `${underageYear}-01-01`;

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'carol@exemple.fr',
        password: 'MotDePasseTresSur2026!',
        birthDate: underageBirthDate,
        acceptedTermsVersion: '2026-11',
        acceptedPrivacyVersion: '2026-11',
      })
      .expect(403);

    expect(res.body).toEqual({
      statusCode: 403,
      errorCode: 'UNDERAGE_NOT_ALLOWED',
      message: expect.any(String),
      details: {},
      timestamp: expect.any(String),
      requestId: expect.any(String),
    });
    expect(prismaMock.users.size).toBe(0);
    expect(sentEmails).toHaveLength(0);
  });

  it('registers, blocks login before OTP, supports resend, verifies OTP with attempt limit, and returns /me', async () => {
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'Sarah@Exemple.fr',
        password: 'MotDePasseTresSur2026!',
        birthDate: '1997-05-14',
        acceptedTermsVersion: '2026-11',
        acceptedPrivacyVersion: '2026-11',
      })
      .expect(201);

    expect(regRes.body).toEqual({
      userId: expect.any(String),
      status: 'PENDING_VERIFICATION',
      verificationChannel: 'EMAIL',
      verificationExpiresAt: expect.any(String),
    });
    expect(prismaMock.consents.map((c) => c.consentType)).toEqual([
      'TERMS_OF_SERVICE',
      'PRIVACY_POLICY',
      'AGE_DECLARATION_18_PLUS',
    ]);
    expect(sentEmails).toHaveLength(1);
    const firstOtp = sentEmails[0].code;

    // Duplicate email rejected with 409 EMAIL_ALREADY_EXISTS
    const dupRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'sarah@exemple.fr',
        password: 'MotDePasseTresSur2026!',
        birthDate: '1997-05-14',
        acceptedTermsVersion: '2026-11',
        acceptedPrivacyVersion: '2026-11',
      })
      .expect(409);
    expect(dupRes.body.errorCode).toBe('EMAIL_ALREADY_EXISTS');

    // Login blocked until email verified
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'sarah@exemple.fr', password: 'MotDePasseTresSur2026!' })
      .expect(403);

    // Resend verification for unknown email returns neutral 204
    await request(app.getHttpServer())
      .post('/api/v1/auth/resend-verification')
      .send({ email: 'unknown@exemple.fr', channel: 'EMAIL' })
      .expect(204);
    expect(sentEmails).toHaveLength(1);

    // Simulate cooldown elapsed (> 60s) before testing resend verification
    for (const [id, vc] of prismaMock.verificationCodes.entries()) {
      prismaMock.verificationCodes.set(id, {
        ...vc,
        createdAt: new Date(Date.now() - 65_000),
      });
    }

    // Resend verification for sarah returns 204 and invalidates old OTP
    await request(app.getHttpServer())
      .post('/api/v1/auth/resend-verification')
      .send({ email: 'sarah@exemple.fr', channel: 'EMAIL' })
      .expect(204);
    expect(sentEmails).toHaveLength(2);
    const secondOtp = sentEmails[1].code;

    // Immediate consecutive resend hits 60s cooldown (429 RATE_LIMIT_EXCEEDED)
    await request(app.getHttpServer())
      .post('/api/v1/auth/resend-verification')
      .send({ email: 'sarah@exemple.fr', channel: 'EMAIL' })
      .expect(429);

    // Old OTP fails
    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-contact')
      .send({
        email: 'sarah@exemple.fr',
        channel: 'EMAIL',
        code: firstOtp === secondOtp ? '000000' : firstOtp,
      })
      .expect(401);

    // Verify with new OTP succeeds
    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-contact')
      .send({ email: 'sarah@exemple.fr', channel: 'EMAIL', code: secondOtp })
      .expect(200);

    expect(verifyRes.body).toEqual({
      accessToken: expect.any(String),
      refreshToken: expect.any(String),
      expiresInSeconds: 900,
      user: {
        id: regRes.body.userId,
        email: 'sarah@exemple.fr',
        role: 'USER',
        status: 'ACTIVE',
        emailVerified: true,
        phoneVerified: false,
        hasCompletedProfile: false,
        createdAt: expect.any(String),
      },
    });

    // /me requires bearer token and returns AuthUserView
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${verifyRes.body.accessToken}`)
      .expect(200);

    expect(meRes.body.id).toBe(regRes.body.userId);
    expect(meRes.body.email).toBe('sarah@exemple.fr');
    expect(meRes.body.status).toBe('ACTIVE');
  });

  it('enforces max 5 OTP verification attempts (429 RATE_LIMIT_EXCEEDED)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'otp-limit@exemple.fr',
        password: 'MotDePasseTresSur2026!',
        birthDate: '1997-05-14',
        acceptedTermsVersion: '2026-11',
        acceptedPrivacyVersion: '2026-11',
      })
      .expect(201);

    const realOtp = sentEmails[0].code;
    const wrongOtp = realOtp === '999999' ? '888888' : '999999';

    for (let i = 0; i < 4; i += 1) {
      await request(app.getHttpServer())
        .post('/api/v1/auth/verify-contact')
        .send({ email: 'otp-limit@exemple.fr', channel: 'EMAIL', code: wrongOtp })
        .expect(401);
    }

    const fifthRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-contact')
      .send({ email: 'otp-limit@exemple.fr', channel: 'EMAIL', code: wrongOtp })
      .expect(429);
    expect(fifthRes.body.errorCode).toBe('RATE_LIMIT_EXCEEDED');

    // Even valid OTP is now blocked until a new OTP is requested
    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-contact')
      .send({ email: 'otp-limit@exemple.fr', channel: 'EMAIL', code: realOtp })
      .expect(429);
  });

  it('supports login, strict refresh rotation, reuse detection revoking family, logout and logout-all', async () => {
    const { refreshToken: initialRefresh } = await registerAndVerifyUser();

    // Wrong password returns 401
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'sarah@exemple.fr', password: 'WrongPassword123!' })
      .expect(401);

    // Valid login creates a second session family
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'sarah@exemple.fr', password: 'MotDePasseTresSur2026!' })
      .expect(200);
    const loginAccess = loginRes.body.accessToken as string;
    const loginRefresh = loginRes.body.refreshToken as string;

    // Rotate initialRefresh -> rotatedRefresh
    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initialRefresh })
      .expect(200);
    const rotatedRefresh = refreshRes.body.refreshToken as string;
    expect(rotatedRefresh).not.toBe(initialRefresh);

    // Reusing initialRefresh triggers 401 REFRESH_TOKEN_REUSED and revokes family
    const reuseRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initialRefresh })
      .expect(401);
    expect(reuseRes.body.errorCode).toBe('REFRESH_TOKEN_REUSED');

    // The descendant rotatedRefresh in the same family is now also revoked!
    const descendantRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rotatedRefresh })
      .expect(401);
    expect(descendantRes.body.errorCode).toBe('REFRESH_TOKEN_REUSED');

    // Second family (loginRefresh) is still active until logout
    const refreshSecondFamily = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: loginRefresh })
      .expect(200);
    const secondFamilyToken2 = refreshSecondFamily.body.refreshToken as string;

    // Logout revokes current family
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${loginAccess}`)
      .send({ refreshToken: secondFamilyToken2 })
      .expect(204);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: secondFamilyToken2 })
      .expect(401);

    // Login twice and call logout-all
    const sessionA = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'sarah@exemple.fr', password: 'MotDePasseTresSur2026!' })
      .expect(200);
    const sessionB = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'sarah@exemple.fr', password: 'MotDePasseTresSur2026!' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${sessionA.body.accessToken}`)
      .expect(204);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: sessionA.body.refreshToken })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: sessionB.body.refreshToken })
      .expect(401);
  });
});
