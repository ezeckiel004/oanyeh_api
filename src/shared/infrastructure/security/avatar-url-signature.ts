import { createHmac, timingSafeEqual } from 'crypto';

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEFAULT_SIGNED_AVATAR_TTL_SECONDS = 7 * 24 * 60 * 60;

export function resolvePublicApiBaseUrl(
  appUrl: string,
  renderExternalUrl?: string,
): string | null {
  for (const rawCandidate of [appUrl, renderExternalUrl ?? '']) {
    const candidate = rawCandidate.trim().replace(/\/+$/, '');
    if (
      candidate.startsWith('https://') &&
      !candidate.includes('localhost') &&
      !candidate.includes('127.0.0.1')
    ) {
      return candidate;
    }
  }
  return null;
}

export function signSignedAvatarUrl(params: {
  baseUrl: string;
  targetUserId: string;
  viewerUserId: string;
  secret: string;
  ttlSeconds?: number;
  nowMs?: number;
}): string {
  const baseUrl = params.baseUrl.trim().replace(/\/+$/, '');
  const target = params.targetUserId.trim().toLowerCase();
  const viewer = params.viewerUserId.trim().toLowerCase();
  const ttlSeconds = params.ttlSeconds ?? DEFAULT_SIGNED_AVATAR_TTL_SECONDS;
  const nowSec = Math.floor((params.nowMs ?? Date.now()) / 1000);
  const exp = nowSec + ttlSeconds;
  const sig = computeAvatarHmac(target, viewer, exp, params.secret);

  return `${baseUrl}/api/v1/profile/avatar/${target}/signed?viewer=${viewer}&exp=${exp}&sig=${sig}`;
}

export function verifySignedAvatarSignature(params: {
  targetUserId: string;
  viewerUserId: string;
  expSec: number;
  sig: string;
  secret: string;
  nowMs?: number;
}): boolean {
  const secret = params.secret.trim();
  const target = params.targetUserId.trim().toLowerCase();
  const viewer = params.viewerUserId.trim().toLowerCase();
  const sig = params.sig.trim().toLowerCase();

  if (secret.length === 0 || sig.length === 0) {
    return false;
  }
  if (!UUID_V4_REGEX.test(target) || !UUID_V4_REGEX.test(viewer)) {
    return false;
  }
  if (!Number.isFinite(params.expSec) || !Number.isInteger(params.expSec)) {
    return false;
  }
  const nowSec = Math.floor((params.nowMs ?? Date.now()) / 1000);
  if (params.expSec <= nowSec) {
    return false;
  }

  const expectedSig = computeAvatarHmac(target, viewer, params.expSec, secret);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

function computeAvatarHmac(
  targetUserId: string,
  viewerUserId: string,
  expSec: number,
  secret: string,
): string {
  return createHmac('sha256', secret)
    .update(`avatar:${targetUserId}:${viewerUserId}:${expSec}`)
    .digest('hex');
}
