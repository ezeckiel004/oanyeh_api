export interface ProcessedAvatarVariants {
  mimeType: 'image/webp';
  clearImageData: Buffer;
  blurMediumData: Buffer;
  blurStrongData: Buffer;
}

export interface IAvatarProcessorPort {
  processAvatar(rawBuffer: Buffer): Promise<ProcessedAvatarVariants>;
  toNotificationJpeg?(imageBuffer: Buffer): Promise<Buffer>;
}
