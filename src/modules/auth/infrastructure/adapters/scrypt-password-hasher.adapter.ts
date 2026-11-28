import { randomBytes, scrypt, timingSafeEqual } from 'crypto';
import { IPasswordHasherPort } from '../../domain/ports/password-hasher.port';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const SALT_BYTES = 16;

function deriveKey(
  password: string,
  salt: Buffer,
  N: number,
  r: number,
  p: number,
  keyLen: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLen, { N, r, p }, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey);
    });
  });
}

export class ScryptPasswordHasherAdapter implements IPasswordHasherPort {
  async hash(plainPassword: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES);
    const derived = await deriveKey(plainPassword, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P, KEY_LENGTH);
    return `$scrypt$N=${SCRYPT_N},r=${SCRYPT_R},p=${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
  }

  async verify(plainPassword: string, passwordHash: string): Promise<boolean> {
    const parts = passwordHash.split('$');
    if (parts.length !== 5 || parts[1] !== 'scrypt') {
      return false;
    }

    const params = this.parseParams(parts[2]);
    if (!params) {
      return false;
    }

    const salt = Buffer.from(parts[3], 'hex');
    const expectedKey = Buffer.from(parts[4], 'hex');
    if (salt.length === 0 || expectedKey.length === 0) {
      return false;
    }

    const derived = await deriveKey(
      plainPassword,
      salt,
      params.N,
      params.r,
      params.p,
      expectedKey.length,
    );

    if (derived.length !== expectedKey.length) {
      return false;
    }

    return timingSafeEqual(derived, expectedKey);
  }

  private parseParams(raw: string): { N: number; r: number; p: number } | null {
    const entries = raw.split(',');
    const map = new Map<string, number>();
    for (const entry of entries) {
      const [key, val] = entry.split('=');
      const parsed = Number(val);
      if (!key || !Number.isInteger(parsed) || parsed <= 0) {
        return null;
      }
      map.set(key, parsed);
    }

    const N = map.get('N');
    const r = map.get('r');
    const p = map.get('p');
    if (!N || !r || !p) {
      return null;
    }
    return { N, r, p };
  }
}
