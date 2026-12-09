import { IConversationRepository } from './conversation.repository.port';
import { IMessageRepository } from './message.repository.port';

export interface ChatUnitOfWorkContext {
  conversations: IConversationRepository;
  messages: IMessageRepository;
}

export interface IChatUnitOfWork {
  runInTransaction<T>(work: (ctx: ChatUnitOfWorkContext) => Promise<T>): Promise<T>;
}
