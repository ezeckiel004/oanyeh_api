export interface UploadChatMediaInput {
  key: string;
  body: Buffer;
  contentType: string;
}

export interface IChatMediaStoragePort {
  isConfigured(): boolean;
  uploadObject(input: UploadChatMediaInput): Promise<void>;
  resolveReadUrl(key: string): Promise<string>;
}
