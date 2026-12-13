export interface IReminderCooldownStore {
  /**
   * Atomically acquires a reminder cooldown slot for `key` if none is currently active.
   * Returns `true` when the reminder may be dispatched, or `false` if still in cooldown.
   */
  tryAcquireReminderSlot(key: string, cooldownSeconds: number, nowUtc: Date): Promise<boolean>;
}
