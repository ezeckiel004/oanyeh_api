import sharp from 'sharp';
import { DeleteMyAvatarUseCase } from '../../src/modules/profiles/application/use-cases/delete-my-avatar.use-case';
import { GetUserAvatarUseCase } from '../../src/modules/profiles/application/use-cases/get-user-avatar.use-case';
import { UploadMyAvatarUseCase } from '../../src/modules/profiles/application/use-cases/upload-my-avatar.use-case';
import {
  AvatarClarity,
  AvatarRecord,
  IAvatarRepository,
} from '../../src/modules/profiles/domain/ports/avatar.repository.port';
import { SharpAvatarProcessorAdapter } from '../../src/modules/profiles/infrastructure/adapters/sharp-avatar-processor.adapter';
import {
  NotFoundDomainError,
  ValidationDomainError,
} from '../../src/shared/domain/domain-error';
import { IClock } from '../../src/shared/domain/ports/clock.port';
import {
  resolvePublicApiBaseUrl,
  signSignedAvatarUrl,
  verifySignedAvatarSignature,
} from '../../src/shared/infrastructure/security/avatar-url-signature';

describe('Profile Avatar Use-Cases & Progressive Blur (Unit)', () => {
  const ALICE = '11111111-1111-4111-8111-111111111111';
  const BOB = '22222222-2222-4222-8222-222222222222';
  const FIXED_NOW = new Date('2026-12-12T13:00:00.000Z');
  const clock: IClock = {
    now: () => new Date(FIXED_NOW.getTime()),
    todayUtcDateString: () => '2026-12-12',
  };

  it('processes valid image into clear + blurred WebP variants, stores, and serves progressive clarity', async () => {
    const store = new Map<string, AvatarRecord>();
    let currentClarity: AvatarClarity = 'BLUR_STRONG';

    const avatarRepo: IAvatarRepository = {
      upsertAvatar: async (data) => {
        const rec: AvatarRecord = {
          userId: data.userId,
          mimeType: data.mimeType,
          clearImageData: data.clearImageData,
          blurMediumData: data.blurMediumData,
          blurStrongData: data.blurStrongData,
          updatedAt: FIXED_NOW,
        };
        store.set(data.userId, rec);
        return rec;
      },
      findAvatarByUserId: async (userId) => store.get(userId) ?? null,
      deleteAvatar: async (userId) => {
        store.delete(userId);
      },
      resolveViewerClarityForTarget: async (viewerId, targetId) =>
        viewerId === targetId ? 'CLEAR' : currentClarity,
    };

    const processor = new SharpAvatarProcessorAdapter();
    const uploadUseCase = new UploadMyAvatarUseCase(avatarRepo, processor, clock);
    const getUseCase = new GetUserAvatarUseCase(avatarRepo, processor);
    const deleteUseCase = new DeleteMyAvatarUseCase(avatarRepo);

    // Reject empty or invalid image
    await expect(uploadUseCase.execute({ userId: ALICE, rawBuffer: Buffer.alloc(0) })).rejects.toThrow(
      ValidationDomainError,
    );
    await expect(
      uploadUseCase.execute({ userId: ALICE, rawBuffer: Buffer.from('not-an-image') }),
    ).rejects.toThrow(ValidationDomainError);

    // Valid PNG generated in-memory via sharp
    const pngBuffer = await sharp({
      create: {
        width: 240,
        height: 240,
        channels: 3,
        background: { r: 139, g: 30, b: 63 },
      },
    })
      .png()
      .toBuffer();

    const uploaded = await uploadUseCase.execute({
      userId: ALICE.toUpperCase(),
      rawBuffer: pngBuffer,
    });
    expect(uploaded.avatarUrl).toBe(`/api/v1/profile/avatar/${ALICE}?v=${FIXED_NOW.getTime()}`);

    const saved = store.get(ALICE)!;
    expect(saved.mimeType).toBe('image/webp');
    expect(saved.clearImageData.length).toBeGreaterThan(saved.blurStrongData.length);

    // Owner always receives CLEAR
    const selfView = await getUseCase.execute({ viewerUserId: ALICE, targetUserId: ALICE });
    expect(selfView.clarity).toBe('CLEAR');
    expect(selfView.data.equals(saved.clearImageData)).toBe(true);

    // Stranger / tier 1 receives BLUR_STRONG
    currentClarity = 'BLUR_STRONG';
    const strongView = await getUseCase.execute({ viewerUserId: BOB, targetUserId: ALICE });
    expect(strongView.clarity).toBe('BLUR_STRONG');
    expect(strongView.data.equals(saved.blurStrongData)).toBe(true);

    // Tier 2..4 receives BLUR_MEDIUM
    currentClarity = 'BLUR_MEDIUM';
    const mediumView = await getUseCase.execute({ viewerUserId: BOB, targetUserId: ALICE });
    expect(mediumView.clarity).toBe('BLUR_MEDIUM');
    expect(mediumView.data.equals(saved.blurMediumData)).toBe(true);

    // Tier 5+ receives CLEAR
    currentClarity = 'CLEAR';
    const clearView = await getUseCase.execute({ viewerUserId: BOB, targetUserId: ALICE });
    expect(clearView.clarity).toBe('CLEAR');
    expect(clearView.data.equals(saved.clearImageData)).toBe(true);

    // JPEG notification format preserves progressive blur while returning 256x256 JPEG
    currentClarity = 'BLUR_STRONG';
    const jpegNotifView = await getUseCase.execute({
      viewerUserId: BOB,
      targetUserId: ALICE,
      format: 'jpeg',
    });
    expect(jpegNotifView.clarity).toBe('BLUR_STRONG');
    expect(jpegNotifView.mimeType).toBe('image/jpeg');
    const jpegMeta = await sharp(jpegNotifView.data).metadata();
    expect(jpegMeta.format).toBe('jpeg');
    expect(jpegMeta.width).toBe(256);

    // HMAC signed avatar URL signs, validates, and rejects tampering or expiry
    const signedUrl = signSignedAvatarUrl({
      baseUrl: 'https://oanyeh-api.onrender.com',
      targetUserId: ALICE,
      viewerUserId: BOB,
      secret: 'super-secret-signing-key-for-tests-1234',
      ttlSeconds: 3600,
      nowMs: FIXED_NOW.getTime(),
    });
    const parsedSigned = new URL(signedUrl);
    const expSec = Number(parsedSigned.searchParams.get('exp'));
    const sig = parsedSigned.searchParams.get('sig')!;
    expect(
      verifySignedAvatarSignature({
        targetUserId: ALICE,
        viewerUserId: BOB,
        expSec,
        sig,
        secret: 'super-secret-signing-key-for-tests-1234',
        nowMs: FIXED_NOW.getTime() + 1000,
      }),
    ).toBe(true);
    expect(
      verifySignedAvatarSignature({
        targetUserId: ALICE,
        viewerUserId: BOB,
        expSec,
        sig: sig.replace(/^./, sig[0] === 'a' ? 'b' : 'a'),
        secret: 'super-secret-signing-key-for-tests-1234',
        nowMs: FIXED_NOW.getTime() + 1000,
      }),
    ).toBe(false);
    expect(
      verifySignedAvatarSignature({
        targetUserId: ALICE,
        viewerUserId: BOB,
        expSec,
        sig,
        secret: 'super-secret-signing-key-for-tests-1234',
        nowMs: FIXED_NOW.getTime() + 4000 * 1000,
      }),
    ).toBe(false);
    expect(resolvePublicApiBaseUrl('http://localhost:3000', 'https://oanyeh-api.onrender.com')).toBe(
      'https://oanyeh-api.onrender.com',
    );
    expect(resolvePublicApiBaseUrl('http://localhost:3000', '')).toBeNull();

    // Delete clears record and subsequent GET throws NotFoundDomainError
    await deleteUseCase.execute(ALICE);
    await expect(getUseCase.execute({ viewerUserId: ALICE, targetUserId: ALICE })).rejects.toThrow(
      NotFoundDomainError,
    );
  });
});
