export interface IChatRateLimiter {
  consumeSendMessageSlot(userId: string, now: Date): Promise<boolean>;
}
