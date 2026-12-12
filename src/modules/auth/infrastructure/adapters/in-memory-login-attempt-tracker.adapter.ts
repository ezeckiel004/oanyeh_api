import { LoginLockoutPolicy } from '../../domain/policies/login-lockout.policy';
import { ILoginAttemptTrackerPort } from '../../domain/ports/login-attempt-tracker.port';

interface AttemptEntry {
  consecutiveFailures: number;
  lastFailedAtMs: number;
  lockedUntilMs: number;
}

export class InMemoryLoginAttemptTrackerAdapter implements ILoginAttemptTrackerPort {
  private readonly entries = new Map<string, AttemptEntry>();

  isLocked(email: string, now: Date): boolean {
    const key = email.trim().toLowerCase();
    const entry = this.entries.get(key);
    if (!entry) {
      return false;
    }
    const nowMs = now.getTime();
    if (entry.lockedUntilMs > nowMs) {
      return true;
    }
    if (nowMs - entry.lastFailedAtMs > LoginLockoutPolicy.FAILURE_RESET_WINDOW_MS) {
      this.entries.delete(key);
    }
    return false;
  }

  recordFailure(email: string, now: Date): void {
    const key = email.trim().toLowerCase();
    const nowMs = now.getTime();
    const existing = this.entries.get(key);

    const consecutiveFailures =
      existing && nowMs - existing.lastFailedAtMs <= LoginLockoutPolicy.FAILURE_RESET_WINDOW_MS
        ? existing.consecutiveFailures + 1
        : 1;

    const lockoutMs = LoginLockoutPolicy.computeLockoutDurationMs(consecutiveFailures);
    this.entries.set(key, {
      consecutiveFailures,
      lastFailedAtMs: nowMs,
      lockedUntilMs: lockoutMs > 0 ? nowMs + lockoutMs : 0,
    });
  }

  reset(email: string): void {
    this.entries.delete(email.trim().toLowerCase());
  }
}
