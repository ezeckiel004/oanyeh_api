import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { cert, getApps, initializeApp, ServiceAccount } from 'firebase-admin/app';
import { getMessaging, Messaging } from 'firebase-admin/messaging';
import { EnvConfig } from '../../../../shared/config/env.schema';
import { PiiRedactingLogger } from '../../../../shared/infrastructure/logging/pii-redacting.logger';
import {
  PushDispatchResult,
  PushNotificationPayload,
} from '../../domain/entities/notification-types';
import { IPushSenderPort } from '../../domain/ports/push-sender.port';

const FIREBASE_APP_NAME = 'oanyeh-fcm';
const FCM_BATCH_LIMIT = 500;
const INVALID_TOKEN_CODES = new Set<string>([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

@Injectable()
export class FcmPushSenderAdapter implements IPushSenderPort {
  private messaging: Messaging | null | undefined;
  private loggedNotConfigured = false;

  constructor(
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly logger: PiiRedactingLogger,
  ) {}

  isConfigured(): boolean {
    return this.resolveCredential() !== null;
  }

  async sendToTokens(
    tokens: string[],
    payload: PushNotificationPayload,
  ): Promise<PushDispatchResult> {
    const uniqueTokens = Array.from(new Set(tokens.filter((t) => t.trim().length > 0)));
    if (uniqueTokens.length === 0) {
      return { sentCount: 0, invalidTokens: [] };
    }

    const messaging = this.getMessaging();
    if (!messaging) {
      return { sentCount: 0, invalidTokens: [] };
    }

    let sentCount = 0;
    const invalidTokens: string[] = [];

    for (let i = 0; i < uniqueTokens.length; i += FCM_BATCH_LIMIT) {
      const batch = uniqueTokens.slice(i, i + FCM_BATCH_LIMIT);
      try {
        const response = await messaging.sendEachForMulticast({
          tokens: batch,
          notification: {
            title: payload.title,
            body: payload.body,
            ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
          },
          data: payload.data,
          android: {
            priority: 'high',
            ...(payload.tag ? { collapseKey: payload.tag } : {}),
            notification: {
              channelId: payload.channelId ?? 'oanyeh_general',
              sound: 'default',
              color: '#8B1E3F',
              ...(payload.tag ? { tag: payload.tag } : {}),
              ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
            },
          },
          apns: {
            payload: {
              aps: {
                sound: 'default',
                ...(payload.imageUrl ? { mutableContent: true } : {}),
                ...(payload.tag ? { threadId: payload.tag } : {}),
              },
            },
            ...(payload.imageUrl ? { fcmOptions: { imageUrl: payload.imageUrl } } : {}),
          },
        });

        sentCount += response.successCount;
        if (response.failureCount > 0) {
          const errorCodes = Array.from(
            new Set(
              response.responses
                .filter((item) => !item.success)
                .map((item) => item.error?.code ?? 'unknown'),
            ),
          );
          this.logger.warn(
            {
              event: 'notifications.fcm_partial_failure',
              failureCount: response.failureCount,
              errorCodes,
            },
            FcmPushSenderAdapter.name,
          );
        }
        response.responses.forEach((item, index) => {
          if (!item.success && item.error?.code && INVALID_TOKEN_CODES.has(item.error.code)) {
            invalidTokens.push(batch[index]);
          }
        });
      } catch (error) {
        this.logger.warn(
          {
            event: 'notifications.fcm_dispatch_failed',
            batchSize: batch.length,
            errorName: error instanceof Error ? error.name : 'UnknownError',
          },
          FcmPushSenderAdapter.name,
        );
      }
    }

    return { sentCount, invalidTokens };
  }

  private getMessaging(): Messaging | null {
    if (this.messaging !== undefined) {
      return this.messaging;
    }

    const serviceAccount = this.resolveCredential();
    if (!serviceAccount) {
      if (!this.loggedNotConfigured) {
        this.loggedNotConfigured = true;
        this.logger.warn(
          { event: 'notifications.fcm_not_configured' },
          FcmPushSenderAdapter.name,
        );
      }
      this.messaging = null;
      return null;
    }

    try {
      const existing = getApps().find((app) => app.name === FIREBASE_APP_NAME);
      const firebaseApp =
        existing ??
        initializeApp(
          {
            credential: cert(serviceAccount),
          },
          FIREBASE_APP_NAME,
        );
      this.messaging = getMessaging(firebaseApp);
      return this.messaging;
    } catch (error) {
      this.logger.error(
        {
          event: 'notifications.fcm_init_failed',
          errorName: error instanceof Error ? error.name : 'UnknownError',
        },
        FcmPushSenderAdapter.name,
      );
      this.messaging = null;
      return null;
    }
  }

  private resolveCredential(): ServiceAccount | null {
    const rawJson = (
      this.configService.get('FIREBASE_SERVICE_ACCOUNT_JSON', { infer: true }) ?? ''
    ).trim();
    if (rawJson.length > 0) {
      const parsed = this.tryParseServiceAccountJson(rawJson);
      if (parsed) {
        return parsed;
      }
    }

    const projectId = (this.configService.get('FIREBASE_PROJECT_ID', { infer: true }) ?? '').trim();
    const clientEmail = (
      this.configService.get('FIREBASE_CLIENT_EMAIL', { infer: true }) ?? ''
    ).trim();
    const rawPrivateKey = (
      this.configService.get('FIREBASE_PRIVATE_KEY', { infer: true }) ?? ''
    ).trim();
    const privateKey = rawPrivateKey.replace(/\\n/g, '\n');

    if (projectId && clientEmail && privateKey) {
      return {
        projectId,
        clientEmail,
        privateKey,
      };
    }

    return null;
  }

  private tryParseServiceAccountJson(raw: string): ServiceAccount | null {
    const candidates = [raw];
    if (!raw.startsWith('{')) {
      try {
        candidates.push(Buffer.from(raw, 'base64').toString('utf8'));
      } catch {
        // Ignore invalid base64
      }
    }

    for (const candidate of candidates) {
      try {
        const parsed = JSON.parse(candidate) as Record<string, unknown>;
        const projectId =
          typeof parsed.project_id === 'string'
            ? parsed.project_id
            : typeof parsed.projectId === 'string'
              ? parsed.projectId
              : '';
        const clientEmail =
          typeof parsed.client_email === 'string'
            ? parsed.client_email
            : typeof parsed.clientEmail === 'string'
              ? parsed.clientEmail
              : '';
        const rawKey =
          typeof parsed.private_key === 'string'
            ? parsed.private_key
            : typeof parsed.privateKey === 'string'
              ? parsed.privateKey
              : '';
        const privateKey = rawKey.replace(/\\n/g, '\n');

        if (projectId && clientEmail && privateKey) {
          return {
            projectId,
            clientEmail,
            privateKey,
          };
        }
      } catch {
        // Try next candidate
      }
    }

    this.logger.warn(
      { event: 'notifications.fcm_invalid_service_account_json' },
      FcmPushSenderAdapter.name,
    );
    return null;
  }
}
