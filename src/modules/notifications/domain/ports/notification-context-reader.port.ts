export interface INotificationContextReader {
  findDisplayNamesByUserIds(userIds: string[]): Promise<Map<string, string>>;

  findActiveUserIds(userIds: string[]): Promise<Set<string>>;

  areUsersBlocked(userAId: string, userBId: string): Promise<boolean>;
}
