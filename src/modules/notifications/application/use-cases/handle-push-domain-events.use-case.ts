import { AccountDeletedPayload, AccountStatusChangedPayload } from '../../../../shared/events/account.events';
import { ChatMessageCreatedPayload } from '../../../../shared/events/chat.events';
import {
  JourneyPartnerAnsweredPayload,
  JourneyTierRevealedPayload,
} from '../../../../shared/events/journey.events';
import {
  InterestReceivedPayload,
  MatchCreatedPayload,
} from '../../../../shared/events/matching.events';
import { SummaryReadyPayload } from '../../../../shared/events/summary.events';
import {
  normalizeNotificationUuid,
  PushNotificationPayload,
} from '../../domain/entities/notification-types';
import { IDevicePushTokenRepository } from '../../domain/ports/device-push-token.repository.port';
import {
  ChatNotificationMediaType,
  INotificationContextReader,
} from '../../domain/ports/notification-context-reader.port';
import { IPushSenderPort } from '../../domain/ports/push-sender.port';

export class HandlePushDomainEventsUseCase {
  constructor(
    private readonly tokenRepo: IDevicePushTokenRepository,
    private readonly contextReader: INotificationContextReader,
    private readonly pushSender: IPushSenderPort,
  ) {}

  /**
   * R7 privacy: pushes a discreet notification when someone sends an interest without revealing PII.
   */
  async onInterestReceived(payload: InterestReceivedPayload): Promise<void> {
    if (!this.pushSender.isConfigured()) {
      return;
    }

    const fromId = normalizeNotificationUuid(payload.fromUserId);
    const toId = normalizeNotificationUuid(payload.toUserId);
    if (fromId === toId || (await this.contextReader.areUsersBlocked(fromId, toId))) {
      return;
    }

    await this.dispatchToUsers([toId], {
      title: "Quelqu'un s'intéresse à vous",
      body: 'Une personne souhaite démarrer un parcours OANYEH avec vous. Ouvrez vos matchs pour lui répondre.',
      data: {
        type: 'INTEREST_RECEIVED',
        route: '/matches',
        fromUserId: fromId,
      },
    });
  }

  async onMatchCreated(payload: MatchCreatedPayload): Promise<void> {
    if (!this.pushSender.isConfigured()) {
      return;
    }

    const lowId = normalizeNotificationUuid(payload.userLowId);
    const highId = normalizeNotificationUuid(payload.userHighId);
    if (await this.contextReader.areUsersBlocked(lowId, highId)) {
      return;
    }

    const names = await this.contextReader.findDisplayNamesByUserIds([lowId, highId]);
    const lowName = names.get(lowId);
    const highName = names.get(highId);

    await Promise.all([
      this.dispatchToUser(lowId, {
        title: 'Nouveau match mutuel !',
        body: highName
          ? `Vous et ${highName} avez matché. Votre discussion et votre parcours sont ouverts.`
          : 'Vous avez un nouveau match mutuel. Votre discussion et votre parcours sont ouverts.',
        data: {
          type: 'MATCH_CREATED',
          route: '/matches',
          matchId: normalizeNotificationUuid(payload.matchId),
        },
      }),
      this.dispatchToUser(highId, {
        title: 'Nouveau match mutuel !',
        body: lowName
          ? `Vous et ${lowName} avez matché. Votre discussion et votre parcours sont ouverts.`
          : 'Vous avez un nouveau match mutuel. Votre discussion et votre parcours sont ouverts.',
        data: {
          type: 'MATCH_CREATED',
          route: '/matches',
          matchId: normalizeNotificationUuid(payload.matchId),
        },
      }),
    ]);
  }

  /**
   * WhatsApp-style push notification: sender displayName as title, clean message preview as body,
   * signed sender avatar URL (respecting R1 progressive blur), and conversation grouping tag.
   */
  async onChatMessageCreated(payload: ChatMessageCreatedPayload): Promise<void> {
    if (!this.pushSender.isConfigured()) {
      return;
    }

    const senderId = normalizeNotificationUuid(payload.senderId);
    const recipientId = normalizeNotificationUuid(payload.recipientId);
    if (senderId === recipientId) {
      return;
    }
    if (await this.contextReader.areUsersBlocked(senderId, recipientId)) {
      return;
    }

    const messageId = normalizeNotificationUuid(payload.messageId);
    const conversationId = normalizeNotificationUuid(payload.conversationId);

    const chatContext = this.contextReader.findChatMessageNotificationContext
      ? await this.contextReader.findChatMessageNotificationContext(
          messageId,
          senderId,
          recipientId,
        )
      : null;

    let senderName = chatContext?.senderDisplayName?.trim() || null;
    if (!senderName) {
      const names = await this.contextReader.findDisplayNamesByUserIds([senderId]);
      senderName = names.get(senderId) ?? null;
    }

    const body = formatMessagePreview(
      chatContext?.messagePreview,
      chatContext?.mediaType,
      chatContext?.mediaDurationMs,
    );
    const senderAvatarUrl = chatContext?.senderAvatarUrl?.trim() || undefined;
    const tag = `chat:${conversationId}`;

    await this.dispatchToUser(recipientId, {
      title: senderName ?? 'Nouveau message',
      body,
      ...(senderAvatarUrl ? { imageUrl: senderAvatarUrl } : {}),
      tag,
      channelId: 'oanyeh_general',
      data: {
        type: 'CHAT_MESSAGE',
        route: `/conversations/${conversationId}`,
        conversationId,
        senderId,
        ...(senderName ? { senderName } : {}),
        ...(senderAvatarUrl ? { senderAvatarUrl } : {}),
      },
    });
  }

  /**
   * R1 invariant: triggers only when partner completes the full tier, never leaking answers.
   */
  async onJourneyPartnerAnswered(payload: JourneyPartnerAnsweredPayload): Promise<void> {
    if (!this.pushSender.isConfigured() || !payload.actorCompletedTier) {
      return;
    }

    const actorId = normalizeNotificationUuid(payload.actorUserId);
    const partnerId = normalizeNotificationUuid(payload.partnerUserId);
    if (await this.contextReader.areUsersBlocked(actorId, partnerId)) {
      return;
    }

    const names = await this.contextReader.findDisplayNamesByUserIds([actorId]);
    const actorName = names.get(actorId) ?? 'Votre partenaire';
    const journeyId = normalizeNotificationUuid(payload.journeyId);
    const tierNumber = payload.tierNumber;

    await this.dispatchToUser(partnerId, {
      title: `Palier ${tierNumber} · À votre tour`,
      body: `${actorName} a terminé le palier ${tierNumber}. Complétez le vôtre pour révéler vos réponses.`,
      data: {
        type: 'JOURNEY_PARTNER_COMPLETED_TIER',
        route: `/journeys/${journeyId}/tiers/${tierNumber}`,
        journeyId,
        tierNumber: String(tierNumber),
      },
    });
  }

  /**
   * R1 invariant: announces tier reveal without sending any answer text in notification payload.
   */
  async onJourneyTierRevealed(payload: JourneyTierRevealedPayload): Promise<void> {
    if (!this.pushSender.isConfigured()) {
      return;
    }

    const userAId = normalizeNotificationUuid(payload.participantAId);
    const userBId = normalizeNotificationUuid(payload.participantBId);
    if (await this.contextReader.areUsersBlocked(userAId, userBId)) {
      return;
    }

    const journeyId = normalizeNotificationUuid(payload.journeyId);
    const tierNumber = payload.tierNumber;
    const notif: PushNotificationPayload = {
      title: `Palier ${tierNumber} révélé !`,
      body: `Vos réponses du palier ${tierNumber} sont prêtes à être découvertes ensemble.`,
      data: {
        type: 'JOURNEY_TIER_REVEALED',
        route: `/journeys/${journeyId}/tiers/${tierNumber}/revelation`,
        journeyId,
        tierNumber: String(tierNumber),
      },
    };

    await this.dispatchToUsers([userAId, userBId], notif);
  }

  async onSummaryReady(payload: SummaryReadyPayload): Promise<void> {
    if (!this.pushSender.isConfigured() || payload.summaryStatus !== 'READY') {
      return;
    }

    const userAId = normalizeNotificationUuid(payload.participantAId);
    const userBId = normalizeNotificationUuid(payload.participantBId);
    if (await this.contextReader.areUsersBlocked(userAId, userBId)) {
      return;
    }

    const journeyId = normalizeNotificationUuid(payload.journeyId);
    const tierNumber = payload.tierNumber;
    const notif: PushNotificationPayload = {
      title: `Synthèse du palier ${tierNumber} prête`,
      body: "Découvrez vos points communs et nouvelles pistes d'échange.",
      data: {
        type: 'SUMMARY_READY',
        route: `/journeys/${journeyId}/tiers/${tierNumber}/revelation`,
        journeyId,
        tierNumber: String(tierNumber),
      },
    };

    await this.dispatchToUsers([userAId, userBId], notif);
  }

  async onAccountDeleted(payload: AccountDeletedPayload): Promise<void> {
    await this.tokenRepo.deleteAllForUser(normalizeNotificationUuid(payload.userId));
  }

  async onAccountStatusChanged(payload: AccountStatusChangedPayload): Promise<void> {
    if (payload.status !== 'ACTIVE') {
      await this.tokenRepo.deleteAllForUser(normalizeNotificationUuid(payload.userId));
    }
  }

  private async dispatchToUser(
    userId: string,
    payload: PushNotificationPayload,
  ): Promise<void> {
    await this.dispatchToUsers([userId], payload);
  }

  private async dispatchToUsers(
    rawUserIds: string[],
    payload: PushNotificationPayload,
  ): Promise<void> {
    const userIds = Array.from(new Set(rawUserIds.map(normalizeNotificationUuid)));
    if (userIds.length === 0) {
      return;
    }

    const activeUserIds = await this.contextReader.findActiveUserIds(userIds);
    const eligibleIds = userIds.filter((id) => activeUserIds.has(id));
    if (eligibleIds.length === 0) {
      return;
    }

    const tokenMap = await this.tokenRepo.findTokensByUserIds(eligibleIds);
    const allTokens = Array.from(
      new Set(
        eligibleIds.flatMap((id) => tokenMap.get(id) ?? []),
      ),
    );
    if (allTokens.length === 0) {
      return;
    }

    const result = await this.pushSender.sendToTokens(allTokens, payload);
    if (result.invalidTokens.length > 0) {
      await this.tokenRepo.deleteTokens(result.invalidTokens);
    }
  }
}

const CHAT_PREVIEW_MAX_LENGTH = 160;

function truncateChatPreview(text: string): string {
  if (text.length <= CHAT_PREVIEW_MAX_LENGTH) {
    return text;
  }
  return `${text.slice(0, CHAT_PREVIEW_MAX_LENGTH - 1).trimEnd()}…`;
}

function formatAudioDuration(durationMs?: number | null): string | null {
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs <= 0) {
    return null;
  }
  const totalSeconds = Math.max(1, Math.round(durationMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = String(totalSeconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function formatMessagePreview(
  rawPreview?: string | null,
  mediaType?: ChatNotificationMediaType,
  mediaDurationMs?: number | null,
): string {
  const collapsed = (rawPreview ?? '').replace(/\s+/g, ' ').trim();

  if (mediaType === 'AUDIO') {
    const formattedDuration = formatAudioDuration(mediaDurationMs);
    return formattedDuration ? `🎤 Message vocal (${formattedDuration})` : '🎤 Message vocal';
  }

  if (mediaType === 'IMAGE') {
    if (collapsed.length === 0 || collapsed === '📷 Photo') {
      return '📷 Photo';
    }
    return truncateChatPreview(`📷 ${collapsed}`);
  }

  if (mediaType === 'VIDEO') {
    if (collapsed.length === 0 || collapsed === '🎬 Vidéo') {
      return '🎬 Vidéo';
    }
    return truncateChatPreview(`🎬 ${collapsed}`);
  }

  if (collapsed.length === 0) {
    return 'Nouveau message';
  }
  return truncateChatPreview(collapsed);
}
