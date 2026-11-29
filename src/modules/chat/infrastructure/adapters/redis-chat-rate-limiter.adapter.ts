import { RedisService } from '../../../../shared/infrastructure/redis/redis.service';
import { IChatRateLimiter } from '../../domain/ports/chat-rate-limiter.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';

export class RedisChatRateLimiterAdapter implements IChatRateLimiter {
  static readonly MAX_MESSAGES_PER_WINDOW = 20;
  static readonly WINDOW_MS = 10_000;

  private readonly localWindows = new Map<string, number[]>();

  constructor(private readonly redisService: RedisService) {}

  async consumeSendMessageSlot(rawUserId: string, now: Date): Promise<boolean> {
    const userId = normalizeUuid(rawUserId);

    try {
      const client =
        typeof this.redisService.getClient === 'function' ? this.redisService.getClient() : null;
      if (client && client.status === 'ready') {
        const key = `chat:rl:msg:${userId}`;
        const count = await client.incr(key);
        if (count === 1) {
          await client.pexpire(key, RedisChatRateLimiterAdapter.WINDOW_MS);
        }
        return count <= RedisChatRateLimiterAdapter.MAX_MESSAGES_PER_WINDOW;
      }
    } catch {
      // Fallback to in-memory sliding window when Redis is unavailable
    }

    return this.consumeLocalSlot(userId, now.getTime());
  }

  private consumeLocalSlot(userId: string, nowMs: number): boolean {
    const cutoff = nowMs - RedisChatRateLimiterAdapter.WINDOW_MS;
    const existing = this.localWindows.get(userId) ?? [];
    const active = existing.filter((ts) => ts > cutoff);

    if (active.length >= RedisChatRateLimiterAdapter.MAX_MESSAGES_PER_WINDOW) {
      this.localWindows.set(userId, active);
      return false;
    }

    active.push(nowMs);
    this.localWindows.set(userId, active);
    return true;
  }
}
