import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../../../shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { ChatMessageCreatedEvent } from '../../../../shared/events/chat.events';
import {
  ChatRateLimitExceededError,
  InvalidClientMessageIdError,
  InvalidMediaUploadError,
  InvalidReplyToMessageIdError,
  MediaStorageNotConfiguredError,
  MessageNotFoundError,
} from '../../domain/errors/chat.errors';
import { ConversationAccessPolicy } from '../../domain/policies/conversation-access.policy';
import { IChatMediaStoragePort } from '../../domain/ports/chat-media-storage.port';
import { IChatRateLimiter } from '../../domain/ports/chat-rate-limiter.port';
import { IChatRealtimePublisher } from '../../domain/ports/chat-realtime-publisher.port';
import { IChatUnitOfWork } from '../../domain/ports/chat-unit-of-work.port';
import { IConversationRepository } from '../../domain/ports/conversation.repository.port';
import { isValidUuidV4, normalizeUuid } from '../../domain/value-objects/uuid.vo';
import { SendMediaMessageInput, SendMediaMessageOutput } from '../dtos/chat.dtos';
import { ChatMapper } from '../mappers/chat.mapper';

type UploadableMediaType = 'IMAGE' | 'AUDIO' | 'VIDEO';

const MAX_BYTES_BY_TYPE: Record<UploadableMediaType, number> = {
  IMAGE: 10 * 1024 * 1024,
  AUDIO: 15 * 1024 * 1024,
  VIDEO: 35 * 1024 * 1024,
};

const DEFAULT_BODY_BY_TYPE: Record<UploadableMediaType, string> = {
  IMAGE: '📷 Photo',
  AUDIO: '🎤 Message vocal',
  VIDEO: '🎬 Vidéo',
};

const MAX_CAPTION_LENGTH = 2000;

const EXTENSION_MIME_BY_TYPE: Record<UploadableMediaType, Record<string, { ext: string; mime: string }>> = {
  IMAGE: {
    jpg: { ext: 'jpg', mime: 'image/jpeg' },
    jpeg: { ext: 'jpg', mime: 'image/jpeg' },
    png: { ext: 'png', mime: 'image/png' },
    webp: { ext: 'webp', mime: 'image/webp' },
    gif: { ext: 'gif', mime: 'image/gif' },
    heic: { ext: 'heic', mime: 'image/heic' },
    heif: { ext: 'heic', mime: 'image/heif' },
  },
  AUDIO: {
    m4a: { ext: 'm4a', mime: 'audio/mp4' },
    mp4: { ext: 'm4a', mime: 'audio/mp4' },
    aac: { ext: 'aac', mime: 'audio/aac' },
    mp3: { ext: 'mp3', mime: 'audio/mpeg' },
    mpeg: { ext: 'mp3', mime: 'audio/mpeg' },
    ogg: { ext: 'ogg', mime: 'audio/ogg' },
    oga: { ext: 'ogg', mime: 'audio/ogg' },
    wav: { ext: 'wav', mime: 'audio/wav' },
    webm: { ext: 'webm', mime: 'audio/webm' },
  },
  VIDEO: {
    mp4: { ext: 'mp4', mime: 'video/mp4' },
    m4v: { ext: 'mp4', mime: 'video/mp4' },
    mov: { ext: 'mov', mime: 'video/quicktime' },
    qt: { ext: 'mov', mime: 'video/quicktime' },
    webm: { ext: 'webm', mime: 'video/webm' },
    '3gp': { ext: '3gp', mime: 'video/3gpp' },
    '3gpp': { ext: '3gp', mime: 'video/3gpp' },
  },
};

const DEFAULT_MIME_AND_EXT: Record<UploadableMediaType, { ext: string; mime: string }> = {
  IMAGE: { ext: 'jpg', mime: 'image/jpeg' },
  AUDIO: { ext: 'm4a', mime: 'audio/mp4' },
  VIDEO: { ext: 'mp4', mime: 'video/mp4' },
};

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heic',
  'audio/mp4': 'm4a',
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/webm': 'webm',
  'video/mp4': 'mp4',
  'video/x-m4v': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'video/3gpp': '3gp',
};

export class SendMediaMessageUseCase {
  constructor(
    private readonly conversationRepo: IConversationRepository,
    private readonly unitOfWork: IChatUnitOfWork,
    private readonly rateLimiter: IChatRateLimiter,
    private readonly mediaStorage: IChatMediaStoragePort,
    private readonly eventBus: IDomainEventBus,
    private readonly realtimePublisher: IChatRealtimePublisher,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: SendMediaMessageInput): Promise<SendMediaMessageOutput> {
    const senderId = normalizeUuid(input.userId);
    const conversationId = normalizeUuid(input.conversationId);
    const clientMessageId = this.normalizeClientMessageId(input.clientMessageId);
    const replyToMessageId = this.normalizeReplyToMessageId(input.replyToMessageId);

    const accessContext = await this.conversationRepo.findAccessContext(conversationId);
    const authorized = ConversationAccessPolicy.assertCanSend(accessContext, senderId);
    const recipientId = ConversationAccessPolicy.getRecipientId(authorized.conversation, senderId);

    if (!this.mediaStorage.isConfigured()) {
      throw new MediaStorageNotConfiguredError();
    }

    const mediaType = this.validateMediaType(input.mediaType);
    const actualSizeBytes = this.validateBufferAndSize(mediaType, input.fileBuffer, input.sizeBytes);
    const { contentType, ext } = this.resolveMimeAndExtension(
      mediaType,
      input.mimeType,
      input.originalName,
    );
    const body = this.resolveBody(mediaType, input.caption);
    const mediaDurationMs = this.resolveDurationMs(mediaType, input.durationMs);

    const now = this.clock.now();
    const allowed = await this.rateLimiter.consumeSendMessageSlot(senderId, now);
    if (!allowed) {
      throw new ChatRateLimitExceededError();
    }

    const messageId = this.idGenerator.nextUuid();
    const key = `chat/${conversationId}/${messageId}.${ext}`;

    await this.mediaStorage.uploadObject({
      key,
      body: input.fileBuffer,
      contentType,
    });

    const created = await this.unitOfWork.runInTransaction(async (ctx) => {
      let resolvedReplyToId: string | null = null;
      if (replyToMessageId) {
        const target = await ctx.messages.findByIdInConversation(conversationId, replyToMessageId);
        if (!target) {
          throw new MessageNotFoundError();
        }
        resolvedReplyToId = target.id;
      }

      const message = await ctx.messages.create({
        id: messageId,
        conversationId,
        senderId,
        senderType: 'USER',
        replyToMessageId: resolvedReplyToId,
        mediaType,
        mediaKey: key,
        mediaMimeType: contentType,
        mediaSizeBytes: actualSizeBytes,
        mediaDurationMs,
        body,
        createdAt: now,
      });
      await ctx.conversations.updateLastMessageAt(conversationId, now);
      return message;
    });

    await this.eventBus.publish(
      new ChatMessageCreatedEvent(
        {
          messageId: created.id,
          conversationId: created.conversationId,
          senderId: created.senderId ?? senderId,
          recipientId,
          ...(clientMessageId ? { clientMessageId } : {}),
          createdAt: created.createdAt,
        },
        undefined,
        now,
      ),
    );

    const resolvedUrl = (await this.mediaStorage.resolveReadUrl(key)) || null;
    const view = ChatMapper.toMessageView(created, resolvedUrl);

    this.realtimePublisher.emitMessageCreated(recipientId, {
      messageId: view.messageId,
      conversationId: view.conversationId,
      ...(clientMessageId ? { clientMessageId } : {}),
      senderId: view.senderId,
      senderType: view.senderType,
      replyToMessageId: view.replyToMessageId ?? null,
      replyTo: view.replyTo ?? null,
      mediaType: view.mediaType,
      mediaUrl: view.mediaUrl,
      mediaMimeType: view.mediaMimeType,
      mediaSizeBytes: view.mediaSizeBytes,
      mediaDurationMs: view.mediaDurationMs,
      body: view.body,
      createdAt: view.createdAt,
    });

    return {
      ...view,
      ...(clientMessageId ? { clientMessageId } : {}),
    };
  }

  private validateMediaType(raw: unknown): UploadableMediaType {
    if (raw === 'IMAGE' || raw === 'AUDIO' || raw === 'VIDEO') {
      return raw;
    }
    throw new InvalidMediaUploadError('Type de média invalide (IMAGE, AUDIO ou VIDEO attendu).');
  }

  private validateBufferAndSize(
    mediaType: UploadableMediaType,
    fileBuffer: Buffer,
    declaredSizeBytes: number,
  ): number {
    if (!Buffer.isBuffer(fileBuffer) || fileBuffer.length === 0 || declaredSizeBytes <= 0) {
      throw new InvalidMediaUploadError('Le fichier média ne peut pas être vide.');
    }

    const actualSize = fileBuffer.length;
    const maxBytes = MAX_BYTES_BY_TYPE[mediaType];
    if (actualSize > maxBytes || declaredSizeBytes > maxBytes) {
      const maxMb = Math.round(maxBytes / (1024 * 1024));
      throw new InvalidMediaUploadError(
        `Le fichier dépasse la taille maximale autorisée (${maxMb} Mo).`,
      );
    }

    return actualSize;
  }

  private resolveMimeAndExtension(
    mediaType: UploadableMediaType,
    rawMimeType: string,
    originalName?: string,
  ): { contentType: string; ext: string } {
    const cleanMime = (rawMimeType ?? '').split(';')[0].trim().toLowerCase();
    const expectedPrefix = `${mediaType.toLowerCase()}/`;

    if (cleanMime.startsWith(expectedPrefix)) {
      const mappedExt = MIME_TO_EXT[cleanMime] ?? DEFAULT_MIME_AND_EXT[mediaType].ext;
      return { contentType: cleanMime, ext: mappedExt };
    }

    if (cleanMime === 'application/octet-stream') {
      const nameExt = this.extractExtension(originalName);
      if (nameExt) {
        const matched = EXTENSION_MIME_BY_TYPE[mediaType][nameExt];
        if (matched) {
          return { contentType: matched.mime, ext: matched.ext };
        }
      }
      const fallback = DEFAULT_MIME_AND_EXT[mediaType];
      return { contentType: fallback.mime, ext: fallback.ext };
    }

    throw new InvalidMediaUploadError(
      `Type MIME "${cleanMime || 'inconnu'}" incompatible avec un média ${mediaType}.`,
    );
  }

  private extractExtension(originalName?: string): string | null {
    if (!originalName) {
      return null;
    }
    const dotIdx = originalName.lastIndexOf('.');
    if (dotIdx < 0 || dotIdx === originalName.length - 1) {
      return null;
    }
    return originalName.slice(dotIdx + 1).trim().toLowerCase();
  }

  private resolveBody(mediaType: UploadableMediaType, caption?: string | null): string {
    if (caption === undefined || caption === null) {
      return DEFAULT_BODY_BY_TYPE[mediaType];
    }
    const trimmed = caption.trim();
    if (trimmed.length === 0) {
      return DEFAULT_BODY_BY_TYPE[mediaType];
    }
    if (trimmed.length > MAX_CAPTION_LENGTH) {
      throw new InvalidMediaUploadError(
        `La légende ne peut pas dépasser ${MAX_CAPTION_LENGTH} caractères.`,
      );
    }
    return trimmed;
  }

  private resolveDurationMs(
    mediaType: UploadableMediaType,
    durationMs?: number | null,
  ): number | null {
    if (mediaType === 'IMAGE' || durationMs === undefined || durationMs === null) {
      return null;
    }
    if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0) {
      throw new InvalidMediaUploadError('La durée du média doit être un entier positif.');
    }
    return Math.round(durationMs);
  }

  private normalizeReplyToMessageId(raw?: string | null): string | null {
    if (raw === undefined || raw === null) {
      return null;
    }
    if (typeof raw !== 'string') {
      throw new InvalidReplyToMessageIdError();
    }
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      return null;
    }
    if (!isValidUuidV4(trimmed)) {
      throw new InvalidReplyToMessageIdError();
    }
    return normalizeUuid(trimmed);
  }

  private normalizeClientMessageId(raw?: string): string | undefined {
    if (raw === undefined) {
      return undefined;
    }
    if (typeof raw !== 'string') {
      throw new InvalidClientMessageIdError();
    }
    const trimmed = raw.trim();
    if (trimmed.length === 0 || trimmed.length > 64) {
      throw new InvalidClientMessageIdError();
    }
    return isValidUuidV4(trimmed) ? trimmed.toLowerCase() : trimmed;
  }
}
