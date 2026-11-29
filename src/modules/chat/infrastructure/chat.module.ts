import { Module } from '@nestjs/common';
import { CLOCK_PORT, IClock } from '../../../shared/domain/ports/clock.port';
import {
  DOMAIN_EVENT_BUS,
  IDomainEventBus,
} from '../../../shared/domain/ports/domain-event-bus.port';
import { ID_GENERATOR, IIdGenerator } from '../../../shared/domain/ports/id-generator.port';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { RedisService } from '../../../shared/infrastructure/redis/redis.service';
import { AuthorizeConversationJoinUseCase } from '../application/use-cases/authorize-conversation-join.use-case';
import { AuthorizeJourneySubscribeUseCase } from '../application/use-cases/authorize-journey-subscribe.use-case';
import { HandleDomainRealtimeEventsUseCase } from '../application/use-cases/handle-domain-realtime-events.use-case';
import { ListConversationsUseCase } from '../application/use-cases/list-conversations.use-case';
import { ListMessagesUseCase } from '../application/use-cases/list-messages.use-case';
import { MarkMessagesReadUseCase } from '../application/use-cases/mark-messages-read.use-case';
import { SendMessageUseCase } from '../application/use-cases/send-message.use-case';
import { VerifySocketUserStatusUseCase } from '../application/use-cases/verify-socket-user-status.use-case';
import { IChatJourneyReader } from '../domain/ports/chat-journey-reader.port';
import { IChatMatchContextReader } from '../domain/ports/chat-match-context-reader.port';
import { IChatRateLimiter } from '../domain/ports/chat-rate-limiter.port';
import { IChatRealtimePublisher } from '../domain/ports/chat-realtime-publisher.port';
import { IChatUnitOfWork } from '../domain/ports/chat-unit-of-work.port';
import { IChatUserStatusReader } from '../domain/ports/chat-user-status-reader.port';
import { IConversationRepository } from '../domain/ports/conversation.repository.port';
import { IMessageRepository } from '../domain/ports/message.repository.port';
import { ChatController } from '../presentation/controllers/chat.controller';
import { RealtimeGateway } from '../presentation/gateways/realtime.gateway';
import { RedisChatRateLimiterAdapter } from './adapters/redis-chat-rate-limiter.adapter';
import { SocketIoRealtimePublisherAdapter } from './adapters/socket-io-realtime-publisher.adapter';
import {
  CHAT_JOURNEY_READER,
  CHAT_MATCH_CONTEXT_READER,
  CHAT_RATE_LIMITER,
  CHAT_REALTIME_NAMESPACE_REGISTRY,
  CHAT_REALTIME_PUBLISHER,
  CHAT_UNIT_OF_WORK,
  CHAT_USER_STATUS_READER,
  CONVERSATION_REPOSITORY,
  MESSAGE_REPOSITORY,
} from './chat.tokens';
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
      provide: CHAT_RATE_LIMITER,
      inject: [RedisService],
      useFactory: (redisService: RedisService) => new RedisChatRateLimiterAdapter(redisService),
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
      inject: [CONVERSATION_REPOSITORY, CLOCK_PORT],
      useFactory: (conversationRepo: IConversationRepository, clock: IClock) =>
        new ListConversationsUseCase(conversationRepo, clock),
    },
    {
      provide: ListMessagesUseCase,
      inject: [CONVERSATION_REPOSITORY, MESSAGE_REPOSITORY],
      useFactory: (conversationRepo: IConversationRepository, messageRepo: IMessageRepository) =>
        new ListMessagesUseCase(conversationRepo, messageRepo),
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
      ],
      useFactory: (
        conversationRepo: IConversationRepository,
        unitOfWork: IChatUnitOfWork,
        rateLimiter: IChatRateLimiter,
        eventBus: IDomainEventBus,
        realtimePublisher: IChatRealtimePublisher,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) =>
        new SendMessageUseCase(
          conversationRepo,
          unitOfWork,
          rateLimiter,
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
      inject: [CHAT_MATCH_CONTEXT_READER, CHAT_REALTIME_PUBLISHER],
      useFactory: (
        matchContextReader: IChatMatchContextReader,
        realtimePublisher: IChatRealtimePublisher,
      ) => new HandleDomainRealtimeEventsUseCase(matchContextReader, realtimePublisher),
    },
    ChatDomainEventListener,
    RealtimeGateway,
  ],
  exports: [CONVERSATION_REPOSITORY, MESSAGE_REPOSITORY, CHAT_REALTIME_PUBLISHER],
})
export class ChatModule {}
