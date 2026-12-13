export type DevicePushPlatformType = 'ANDROID' | 'IOS' | 'WEB';

export interface DevicePushTokenRecord {
  id: string;
  userId: string;
  token: string;
  platform: DevicePushPlatformType;
  lastSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  data: Record<string, string>;
  imageUrl?: string;
  tag?: string;
  channelId?: string;
}

export interface PushDispatchResult {
  sentCount: number;
  invalidTokens: string[];
}

export function normalizeNotificationUuid(raw: string): string {
  return raw.trim().toLowerCase();
}
