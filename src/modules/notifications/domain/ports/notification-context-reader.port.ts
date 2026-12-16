export type ChatNotificationMediaType = 'TEXT' | 'IMAGE' | 'AUDIO' | 'VIDEO';

export interface ChatMessageNotificationContext {
  senderDisplayName: string | null;
  senderAvatarUrl: string | null;
  messagePreview: string | null;
  mediaType?: ChatNotificationMediaType;
  mediaDurationMs?: number | null;
}

export interface INotificationContextReader {
  findDisplayNamesByUserIds(userIds: string[]): Promise<Map<string, string>>;

  findActiveUserIds(userIds: string[]): Promise<Set<string>>;

  areUsersBlocked(userAId: string, userBId: string): Promise<boolean>;

  findChatMessageNotificationContext?(
    messageId: string,
    senderId: string,
    recipientId: string,
  ): Promise<ChatMessageNotificationContext>;
}
