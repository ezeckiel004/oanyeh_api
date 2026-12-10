import { PushDispatchResult, PushNotificationPayload } from '../entities/notification-types';

export interface IPushSenderPort {
  isConfigured(): boolean;

  sendToTokens(tokens: string[], payload: PushNotificationPayload): Promise<PushDispatchResult>;
}
