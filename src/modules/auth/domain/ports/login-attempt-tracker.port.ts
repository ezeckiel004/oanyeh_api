export interface ILoginAttemptTrackerPort {
  isLocked(email: string, now: Date): boolean;
  recordFailure(email: string, now: Date): void;
  reset(email: string): void;
}
