import { RedisService } from '../../../../shared/infrastructure/redis/redis.service';
import { IReminderCooldownStore } from '../../domain/ports/reminder-cooldown-store.port';

export class RedisReminderCooldownStoreAdapter implements IReminderCooldownStore {
  private readonly fallbackExpiriesMs = new Map<string, number>();

  constructor(private readonly redisService?: RedisService) {}

  async tryAcquireReminderSlot(
    key: string,
    cooldownSeconds: number,
    nowUtc: Date,
  ): Promise<boolean> {
    if (cooldownSeconds <= 0) {
      return true;
    }

    const client =
      this.redisService && typeof this.redisService.getClient === 'function'
        ? this.redisService.getClient()
        : null;

    if (client && client.status === 'ready') {
      try {
        const result = await client.set(key, '1', 'EX', cooldownSeconds, 'NX');
        return result === 'OK';
      } catch {
        // Fallback cleanly to in-process memory if Redis is momentarily unavailable.
      }
    }

    const nowMs = nowUtc.getTime();
    this.pruneExpiredFallbackEntries(nowMs);

    const existingExpiryMs = this.fallbackExpiriesMs.get(key);
    if (existingExpiryMs !== undefined && existingExpiryMs > nowMs) {
      return false;
    }

    this.fallbackExpiriesMs.set(key, nowMs + cooldownSeconds * 1000);
    return true;
  }

  private pruneExpiredFallbackEntries(nowMs: number): void {
    if (this.fallbackExpiriesMs.size <= 500) {
      return;
    }
    for (const [entryKey, expiryMs] of this.fallbackExpiriesMs.entries()) {
      if (expiryMs <= nowMs) {
        this.fallbackExpiriesMs.delete(entryKey);
      }
    }
  }
}
