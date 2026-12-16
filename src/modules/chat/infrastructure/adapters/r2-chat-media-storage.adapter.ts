import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../../../../shared/config/env.schema';
import {
  IChatMediaStoragePort,
  UploadChatMediaInput,
} from '../../domain/ports/chat-media-storage.port';

const PRESIGNED_GET_TTL_SECONDS = 6 * 60 * 60; // 6 hours

@Injectable()
export class R2ChatMediaStorageAdapter implements IChatMediaStoragePort {
  private client: S3Client | null = null;
  private cachedSignature: string | null = null;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {}

  isConfigured(): boolean {
    const cfg = this.readConfig();
    return Boolean(
      cfg.accountId && cfg.accessKeyId && cfg.secretAccessKey && cfg.bucketName,
    );
  }

  async uploadObject(input: UploadChatMediaInput): Promise<void> {
    const cfg = this.readConfig();
    const client = this.getClient(cfg);
    if (!client || !cfg.bucketName) {
      throw new Error('Cloudflare R2 storage is not configured.');
    }

    const cleanKey = input.key.replace(/^\/+/, '');
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucketName,
        Key: cleanKey,
        Body: input.body,
        ContentType: input.contentType,
      }),
    );
  }

  async resolveReadUrl(key: string): Promise<string> {
    const cleanKey = key.replace(/^\/+/, '');
    if (!cleanKey) {
      return '';
    }

    const cfg = this.readConfig();
    if (cfg.publicUrl.startsWith('https://')) {
      return `${cfg.publicUrl.replace(/\/+$/, '')}/${cleanKey}`;
    }

    const client = this.getClient(cfg);
    if (!client || !cfg.bucketName) {
      return '';
    }

    return getSignedUrl(
      client,
      new GetObjectCommand({
        Bucket: cfg.bucketName,
        Key: cleanKey,
      }),
      { expiresIn: PRESIGNED_GET_TTL_SECONDS },
    );
  }

  private readConfig() {
    return {
      accountId: (this.configService.get('R2_ACCOUNT_ID', { infer: true }) ?? '').trim(),
      accessKeyId: (this.configService.get('R2_ACCESS_KEY_ID', { infer: true }) ?? '').trim(),
      secretAccessKey: (
        this.configService.get('R2_SECRET_ACCESS_KEY', { infer: true }) ?? ''
      ).trim(),
      bucketName: (this.configService.get('R2_BUCKET_NAME', { infer: true }) ?? '').trim(),
      publicUrl: (this.configService.get('R2_PUBLIC_URL', { infer: true }) ?? '').trim(),
    };
  }

  private getClient(cfg: ReturnType<R2ChatMediaStorageAdapter['readConfig']>): S3Client | null {
    if (!cfg.accountId || !cfg.accessKeyId || !cfg.secretAccessKey || !cfg.bucketName) {
      return null;
    }
    const signature = `${cfg.accountId}:${cfg.accessKeyId}:${cfg.bucketName}`;
    if (!this.client || this.cachedSignature !== signature) {
      this.client = new S3Client({
        region: 'auto',
        endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: cfg.accessKeyId,
          secretAccessKey: cfg.secretAccessKey,
        },
      });
      this.cachedSignature = signature;
    }
    return this.client;
  }
}
