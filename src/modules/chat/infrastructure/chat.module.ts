import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../../../shared/config/env.schema';
import { CLOCK_PORT, IClock } from '../../../shared/domain/ports/clock.port';
import {
  DOMAIN_EVENT_BUS,
  IDomainEventBus,
} from '../../../shared/domain/ports/domain-event-bus.port';
import { ID_GENERATOR, IIdGenerator } from '../../../shared/domain/ports/id-generator.port';
import { LlmJsonClient } from '../../../shared/infrastructure/ai/llm-json.client';
import { PiiRedactingLogger } from '../../../shared/infrastructure/logging/pii-redacting.logger';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { RedisService } from '../../../shared/infrastructure/redis/redis.service';
import { AuthorizeConversationJoinUseCase } from '../application/use-cases/authorize-conversation-join.use-case';
import { AuthorizeJourneySubscribeUseCase } from '../application/use-cases/authorize-journey-subscribe.use-case';
import { HandleDomainRealtimeEventsUseCase } from '../application/use-cases/handle-domain-realtime-events.use-case';
import { ListConversationsUseCase } from '../application/use-cases/list-conversations.use-case';
import { ListMessagesUseCase } from '../application/use-cases/list-messages.use-case';
import { MarkMessagesReadUseCase } from '../application/use-cases/mark-messages-read.use-case';
import { PostAiCompanionMessageUseCase } from '../application/use-cases/post-ai-companion-message.use-case';
import { SendMediaMessageUseCase } from '../application/use-cases/send-media-message.use-case';
import { SendMessageUseCase } from '../application/use-cases/send-message.use-case';
import { ToggleAiCompanionUseCase } from '../application/use-cases/toggle-ai-companion.use-case';
import { TriggerAiChatPromptUseCase } from '../application/use-cases/trigger-ai-chat-prompt.use-case';
import { VerifySocketUserStatusUseCase } from '../application/use-cases/verify-socket-user-status.use-case';
import { IAiChatCompanionPort } from '../domain/ports/ai-chat-companion.port';
import { IChatAiContextReader } from '../domain/ports/chat-ai-context-reader.port';
import { IChatJourneyReader } from '../domain/ports/chat-journey-reader.port';
import { IChatMatchContextReader } from '../domain/ports/chat-match-context-reader.port';
import { IChatMediaStoragePort } from '../domain/ports/chat-media-storage.port';
import { IChatRateLimiter } from '../domain/ports/chat-rate-limiter.port';
import { IChatRealtimePublisher } from '../domain/ports/chat-realtime-publisher.port';
import { IChatUnitOfWork } from '../domain/ports/chat-unit-of-work.port';
import { IChatUserStatusReader } from '../domain/ports/chat-user-status-reader.port';
import { IConversationRepository } from '../domain/ports/conversation.repository.port';
import { IMessageRepository } from '../domain/ports/message.repository.port';
import { ChatController } from '../presentation/controllers/chat.controller';
import { RealtimeGateway } from '../presentation/gateways/realtime.gateway';
import { LlmChatCompanionAdapter } from './adapters/llm-chat-companion.adapter';
import { R2ChatMediaStorageAdapter } from './adapters/r2-chat-media-storage.adapter';
import { RedisChatRateLimiterAdapter } from './adapters/redis-chat-rate-limiter.adapter';
import { SocketIoRealtimePublisherAdapter } from './adapters/socket-io-realtime-publisher.adapter';
import {
  AI_CHAT_COMPANION_PORT,
  CHAT_AI_CONTEXT_READER,
  CHAT_JOURNEY_READER,
  CHAT_MATCH_CONTEXT_READER,
  CHAT_MEDIA_STORAGE,
  CHAT_RATE_LIMITER,
  CHAT_REALTIME_NAMESPACE_REGISTRY,
  CHAT_REALTIME_PUBLISHER,
  CHAT_UNIT_OF_WORK,
  CHAT_USER_STATUS_READER,
  CONVERSATION_REPOSITORY,
  MESSAGE_REPOSITORY,
} from './chat.tokens';
import { PrismaChatAiContextReader } from './prisma/prisma-chat-ai-context.reader';
import { PrismaChatJourneyReader } from './prisma/prisma-chat-journey.reader';
import { PrismaChatMatchContextReader } from './prisma/prisma-chat-match-context.reader';
import { PrismaChatUnitOfWork } from './prisma/prisma-chat-unit-of-work';
import { PrismaChatUserStatusReader } from './prisma/prisma-chat-user-status.reader';
import { PrismaConversationRepository } from './prisma/prisma-conversation.repository';
import { PrismaMessageRepository } from './prisma/prisma-message.repository';
import { ChatDomainEventListener } from './processors/chat-domain-event.listener';

@Module({
  controllers: [ChatController],
  providers: [
    {
      provide: CONVERSATION_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaConversationRepository(prisma),
    },
    {
      provide: MESSAGE_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaMessageRepository(prisma),
    },
    {
      provide: CHAT_UNIT_OF_WORK,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaChatUnitOfWork(prisma),
    },
    {
      provide: CHAT_USER_STATUS_READER,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaChatUserStatusReader(prisma),
    },
    {
      provide: CHAT_JOURNEY_READER,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaChatJourneyReader(prisma),
    },
    {
      provide: CHAT_MATCH_CONTEXT_READER,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaChatMatchContextReader(prisma),
    },
    {
      provide: CHAT_AI_CONTEXT_READER,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaChatAiContextReader(prisma),
    },
    {
      provide: AI_CHAT_COMPANION_PORT,
      inject: [LlmJsonClient, PiiRedactingLogger],
      useFactory: (llmClient: LlmJsonClient, logger: PiiRedactingLogger) =>
        new LlmChatCompanionAdapter(llmClient, logger),
    },
    {
      provide: CHAT_RATE_LIMITER,
      inject: [RedisService],
      useFactory: (redisService: RedisService) => new RedisChatRateLimiterAdapter(redisService),
    },
    {
      provide: CHAT_MEDIA_STORAGE,
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) =>
        new R2ChatMediaStorageAdapter(configService),
    },
    {
      provide: SocketIoRealtimePublisherAdapter,
      useFactory: () => new SocketIoRealtimePublisherAdapter(),
    },
    {
      provide: CHAT_REALTIME_PUBLISHER,
      useExisting: SocketIoRealtimePublisherAdapter,
    },
    {
      provide: CHAT_REALTIME_NAMESPACE_REGISTRY,
      useExisting: SocketIoRealtimePublisherAdapter,
    },
    {
      provide: ListConversationsUseCase,
      inject: [CONVERSATION_REPOSITORY, CLOCK_PORT, CHAT_MEDIA_STORAGE],
      useFactory: (
        conversationRepo: IConversationRepository,
        clock: IClock,
        mediaStorage: IChatMediaStoragePort,
      ) => new ListConversationsUseCase(conversationRepo, clock, mediaStorage),
    },
    {
      provide: ListMessagesUseCase,
      inject: [CONVERSATION_REPOSITORY, MESSAGE_REPOSITORY, CHAT_MEDIA_STORAGE],
      useFactory: (
        conversationRepo: IConversationRepository,
        messageRepo: IMessageRepository,
        mediaStorage: IChatMediaStoragePort,
      ) => new ListMessagesUseCase(conversationRepo, messageRepo, mediaStorage),
    },
    {
      provide: PostAiCompanionMessageUseCase,
      inject: [
        CHAT_AI_CONTEXT_READER,
        AI_CHAT_COMPANION_PORT,
        CHAT_UNIT_OF_WORK,
        CHAT_REALTIME_PUBLISHER,
        CLOCK_PORT,
        ID_GENERATOR,
      ],
      useFactory: (
        contextReader: IChatAiContextReader,
        aiCompanion: IAiChatCompanionPort,
        unitOfWork: IChatUnitOfWork,
        realtimePublisher: IChatRealtimePublisher,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) =>
        new PostAiCompanionMessageUseCase(
          contextReader,
          aiCompanion,
          unitOfWork,
          realtimePublisher,
          clock,
          idGenerator,
        ),
    },
    {
      provide: ToggleAiCompanionUseCase,
      inject: [CONVERSATION_REPOSITORY, CHAT_AI_CONTEXT_READER],
      useFactory: (
        conversationRepo: IConversationRepository,
        contextReader: IChatAiContextReader,
      ) => new ToggleAiCompanionUseCase(conversationRepo, contextReader),
    },
    {
      provide: TriggerAiChatPromptUseCase,
      inject: [
        CONVERSATION_REPOSITORY,
        CHAT_RATE_LIMITER,
        PostAiCompanionMessageUseCase,
        CLOCK_PORT,
      ],
      useFactory: (
        conversationRepo: IConversationRepository,
        rateLimiter: IChatRateLimiter,
        postAiCompanionMessageUseCase: PostAiCompanionMessageUseCase,
        clock: IClock,
      ) =>
        new TriggerAiChatPromptUseCase(
          conversationRepo,
          rateLimiter,
          postAiCompanionMessageUseCase,
          clock,
        ),
    },
    {
      provide: SendMessageUseCase,
      inject: [
        CONVERSATION_REPOSITORY,
        CHAT_UNIT_OF_WORK,
        CHAT_RATE_LIMITER,
        DOMAIN_EVENT_BUS,
        CHAT_REALTIME_PUBLISHER,
        CLOCK_PORT,
        ID_GENERATOR,
        PostAiCompanionMessageUseCase,
      ],
      useFactory: (
        conversationRepo: IConversationRepository,
        unitOfWork: IChatUnitOfWork,
        rateLimiter: IChatRateLimiter,
        eventBus: IDomainEventBus,
        realtimePublisher: IChatRealtimePublisher,
        clock: IClock,
        idGenerator: IIdGenerator,
        postAiCompanionMessageUseCase: PostAiCompanionMessageUseCase,
      ) =>
        new SendMessageUseCase(
          conversationRepo,
          unitOfWork,
          rateLimiter,
          eventBus,
          realtimePublisher,
          clock,
          idGenerator,
          postAiCompanionMessageUseCase,
        ),
    },
    {
      provide: SendMediaMessageUseCase,
      inject: [
        CONVERSATION_REPOSITORY,
        CHAT_UNIT_OF_WORK,
        CHAT_RATE_LIMITER,
        CHAT_MEDIA_STORAGE,
        DOMAIN_EVENT_BUS,
        CHAT_REALTIME_PUBLISHER,
        CLOCK_PORT,
        ID_GENERATOR,
      ],
      useFactory: (
        conversationRepo: IConversationRepository,
        unitOfWork: IChatUnitOfWork,
        rateLimiter: IChatRateLimiter,
        mediaStorage: IChatMediaStoragePort,
        eventBus: IDomainEventBus,
        realtimePublisher: IChatRealtimePublisher,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) =>
        new SendMediaMessageUseCase(
          conversationRepo,
          unitOfWork,
          rateLimiter,
          mediaStorage,
          eventBus,
          realtimePublisher,
          clock,
          idGenerator,
        ),
    },
    {
      provide: MarkMessagesReadUseCase,
      inject: [
        CONVERSATION_REPOSITORY,
        MESSAGE_REPOSITORY,
        DOMAIN_EVENT_BUS,
        CHAT_REALTIME_PUBLISHER,
        CLOCK_PORT,
      ],
      useFactory: (
        conversationRepo: IConversationRepository,
        messageRepo: IMessageRepository,
        eventBus: IDomainEventBus,
        realtimePublisher: IChatRealtimePublisher,
        clock: IClock,
      ) =>
        new MarkMessagesReadUseCase(
          conversationRepo,
          messageRepo,
          eventBus,
          realtimePublisher,
          clock,
        ),
    },
    {
      provide: AuthorizeConversationJoinUseCase,
      inject: [CONVERSATION_REPOSITORY],
      useFactory: (conversationRepo: IConversationRepository) =>
        new AuthorizeConversationJoinUseCase(conversationRepo),
    },
    {
      provide: AuthorizeJourneySubscribeUseCase,
      inject: [CHAT_JOURNEY_READER],
      useFactory: (journeyReader: IChatJourneyReader) =>
        new AuthorizeJourneySubscribeUseCase(journeyReader),
    },
    {
      provide: VerifySocketUserStatusUseCase,
      inject: [CHAT_USER_STATUS_READER],
      useFactory: (userStatusReader: IChatUserStatusReader) =>
        new VerifySocketUserStatusUseCase(userStatusReader),
    },
    {
      provide: HandleDomainRealtimeEventsUseCase,
      inject: [
        CHAT_MATCH_CONTEXT_READER,
        CHAT_REALTIME_PUBLISHER,
        PostAiCompanionMessageUseCase,
      ],
      useFactory: (
        matchContextReader: IChatMatchContextReader,
        realtimePublisher: IChatRealtimePublisher,
        postAiCompanionMessageUseCase: PostAiCompanionMessageUseCase,
      ) =>
        new HandleDomainRealtimeEventsUseCase(
          matchContextReader,
          realtimePublisher,
          postAiCompanionMessageUseCase,
        ),
    },
    ChatDomainEventListener,
    RealtimeGateway,
  ],
  exports: [CONVERSATION_REPOSITORY, MESSAGE_REPOSITORY, CHAT_REALTIME_PUBLISHER],
})
export class ChatModule {}
