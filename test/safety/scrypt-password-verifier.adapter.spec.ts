import { randomBytes, scryptSync } from 'crypto';
import { ScryptPasswordVerifierAdapter } from '../../src/modules/safety/infrastructure/adapters/scrypt-password-verifier.adapter';

describe('ScryptPasswordVerifierAdapter (Unit)', () => {
  const verifier = new ScryptPasswordVerifierAdapter();

  function hashScrypt(password: string): string {
    const salt = randomBytes(16);
    const derived = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
    return `$scrypt$N=16384,r=8,p=1$${salt.toString('hex')}$${derived.toString('hex')}`;
  }

  it('returns true for valid password and false for wrong password', async () => {
    const hash = hashScrypt('MotDePasseTresSur2026!');

    expect(await verifier.verify('MotDePasseTresSur2026!', hash)).toBe(true);
    expect(await verifier.verify('MauvaisMotDePasse', hash)).toBe(false);
  });

  it('returns false for malformed scrypt hashes', async () => {
    expect(await verifier.verify('pwd', '!DELETED_ACCOUNT!')).toBe(false);
    expect(await verifier.verify('pwd', '$bcrypt$N=16384,r=8,p=1$aa$bb')).toBe(false);
    expect(await verifier.verify('pwd', '$scrypt$N=0,r=8,p=1$aa$bb')).toBe(false);
    expect(await verifier.verify('pwd', '$scrypt$N=16384,r=8$aa$bb')).toBe(false);
    expect(await verifier.verify('pwd', '$scrypt$N=16384,r=8,p=1$$bb')).toBe(false);
  });
});
