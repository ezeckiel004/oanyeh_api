import { CryptoOtpCodeGeneratorAdapter } from '../../src/modules/auth/infrastructure/adapters/crypto-otp-code-generator.adapter';
import { ScryptPasswordHasherAdapter } from '../../src/modules/auth/infrastructure/adapters/scrypt-password-hasher.adapter';

describe('Auth Crypto Adapters', () => {
  it('hashes and verifies passwords with ScryptPasswordHasherAdapter', async () => {
    const hasher = new ScryptPasswordHasherAdapter();
    const hash = await hasher.hash('MotDePasseTresSur2026!');

    expect(hash.startsWith('$scrypt$')).toBe(true);
    expect(hash).not.toContain('MotDePasseTresSur2026!');
    await expect(hasher.verify('MotDePasseTresSur2026!', hash)).resolves.toBe(true);
    await expect(hasher.verify('MauvaisMotDePasse', hash)).resolves.toBe(false);
    await expect(hasher.verify('anything', 'malformed-hash')).resolves.toBe(false);
  });

  it('generates 6-digit OTPs and verifies HMAC hashes safely', () => {
    const generator = new CryptoOtpCodeGeneratorAdapter('test-secret-key');
    const code = generator.generateSixDigitCode();

    expect(code).toMatch(/^\d{6}$/);
    const hash = generator.hashCode('verif-1', code);
    expect(hash).not.toContain(code);
    expect(generator.verifyCode('verif-1', code, hash)).toBe(true);
    expect(generator.verifyCode('verif-2', code, hash)).toBe(false);
    expect(generator.verifyCode('verif-1', code === '000000' ? '111111' : '000000', hash)).toBe(
      false,
    );
  });
});
