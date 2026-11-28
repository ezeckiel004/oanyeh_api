import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { IOtpCodeGeneratorPort } from '../../domain/ports/otp-code-generator.port';

export class CryptoOtpCodeGeneratorAdapter implements IOtpCodeGeneratorPort {
  constructor(private readonly hmacSecret: string) {}

  generateSixDigitCode(): string {
    return randomInt(0, 1_000_000).toString().padStart(6, '0');
  }

  hashCode(verificationId: string, plainCode: string): string {
    return createHmac('sha256', this.hmacSecret)
      .update(`${verificationId}:${plainCode}`)
      .digest('hex');
  }

  verifyCode(verificationId: string, plainCode: string, codeHash: string): boolean {
    const computedHex = this.hashCode(verificationId, plainCode);
    const computedBuf = Buffer.from(computedHex, 'hex');
    const expectedBuf = Buffer.from(codeHash, 'hex');
    if (computedBuf.length === 0 || computedBuf.length !== expectedBuf.length) {
      return false;
    }
    return timingSafeEqual(computedBuf, expectedBuf);
  }
}
