import {
  DevicePushPlatformType,
  DevicePushTokenRecord,
} from '../entities/notification-types';

export interface UpsertDevicePushTokenInput {
  id: string;
  userId: string;
  token: string;
  platform: DevicePushPlatformType;
  now: Date;
}

export interface IDevicePushTokenRepository {
  upsertToken(input: UpsertDevicePushTokenInput): Promise<DevicePushTokenRecord>;

  deleteTokenForUser(userId: string, token: string): Promise<void>;

  deleteAllForUser(userId: string): Promise<void>;

  deleteTokens(tokens: string[]): Promise<void>;

  findTokensByUserIds(userIds: string[]): Promise<Map<string, string[]>>;
}
