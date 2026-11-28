export interface IOtpCodeGeneratorPort {
  generateSixDigitCode(): string;
  hashCode(verificationId: string, plainCode: string): string;
  verifyCode(verificationId: string, plainCode: string, codeHash: string): boolean;
}
