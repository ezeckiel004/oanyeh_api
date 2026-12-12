export class LoginLockoutPolicy {
  static readonly SHORT_LOCK_THRESHOLD = 5;
  static readonly LONG_LOCK_THRESHOLD = 10;
  static readonly SHORT_LOCK_SECONDS = 60;
  static readonly LONG_LOCK_SECONDS = 300;
  static readonly FAILURE_RESET_WINDOW_MS = 15 * 60 * 1000;

  static computeLockoutDurationMs(consecutiveFailures: number): number {
    if (consecutiveFailures >= LoginLockoutPolicy.LONG_LOCK_THRESHOLD) {
      return LoginLockoutPolicy.LONG_LOCK_SECONDS * 1000;
    }
    if (consecutiveFailures >= LoginLockoutPolicy.SHORT_LOCK_THRESHOLD) {
      return LoginLockoutPolicy.SHORT_LOCK_SECONDS * 1000;
    }
    return 0;
  }
}
