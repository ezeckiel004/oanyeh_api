export class OtpPolicy {
  static readonly TTL_MINUTES = 15;
  static readonly MAX_ATTEMPTS = 5;
  static readonly RESEND_WINDOW_MINUTES = 15;
  static readonly MAX_RESENDS_IN_WINDOW = 5;
  static readonly RESEND_COOLDOWN_SECONDS = 60;

  static computeExpiresAt(now: Date): Date {
    return new Date(now.getTime() + OtpPolicy.TTL_MINUTES * 60 * 1000);
  }

  static computeResendWindowStart(now: Date): Date {
    return new Date(now.getTime() - OtpPolicy.RESEND_WINDOW_MINUTES * 60 * 1000);
  }

  static computeResendCooldownStart(now: Date): Date {
    return new Date(now.getTime() - OtpPolicy.RESEND_COOLDOWN_SECONDS * 1000);
  }

  static isExpired(expiresAt: Date, now: Date): boolean {
    return expiresAt.getTime() <= now.getTime();
  }

  static hasExceededMaxAttempts(attempts: number): boolean {
    return attempts >= OtpPolicy.MAX_ATTEMPTS;
  }
}
