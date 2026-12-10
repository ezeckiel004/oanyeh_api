import { AiChatPromptKind } from '../entities/chat-types';
import { ChatAiContextData } from './chat-ai-context-reader.port';

export interface GenerateChatCompanionMessageInput {
  context: ChatAiContextData;
  promptKind: AiChatPromptKind;
  userPrompt?: string | null;
  focusTierNumber?: number | null;
}

export interface IAiChatCompanionPort {
  generateReply(input: GenerateChatCompanionMessageInput): Promise<string>;
}
