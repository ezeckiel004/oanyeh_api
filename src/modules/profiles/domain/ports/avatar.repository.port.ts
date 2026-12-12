export type AvatarClarity = 'CLEAR' | 'BLUR_MEDIUM' | 'BLUR_STRONG';

export interface AvatarRecord {
  userId: string;
  mimeType: string;
  clearImageData: Buffer;
  blurMediumData: Buffer;
  blurStrongData: Buffer;
  updatedAt: Date;
}

export interface UpsertAvatarData {
  userId: string;
  mimeType: string;
  clearImageData: Buffer;
  blurMediumData: Buffer;
  blurStrongData: Buffer;
  avatarUrl: string;
}

export interface IAvatarRepository {
  upsertAvatar(data: UpsertAvatarData): Promise<AvatarRecord>;
  findAvatarByUserId(userId: string): Promise<AvatarRecord | null>;
  deleteAvatar(userId: string): Promise<void>;
  resolveViewerClarityForTarget(
    viewerUserId: string,
    targetUserId: string,
  ): Promise<AvatarClarity>;
}
