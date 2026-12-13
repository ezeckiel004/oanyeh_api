import sharp, { Metadata } from 'sharp';
import { ValidationDomainError } from '../../../../shared/domain/domain-error';
import {
  IAvatarProcessorPort,
  ProcessedAvatarVariants,
} from '../../domain/ports/avatar-processor.port';

export class SharpAvatarProcessorAdapter implements IAvatarProcessorPort {
  static readonly MAX_INPUT_BYTES = 5 * 1024 * 1024;
  private static readonly ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp', 'heif', 'gif']);

  async processAvatar(rawBuffer: Buffer): Promise<ProcessedAvatarVariants> {
    if (!rawBuffer || rawBuffer.length === 0) {
      throw new ValidationDomainError('Aucun fichier image fourni.');
    }
    if (rawBuffer.length > SharpAvatarProcessorAdapter.MAX_INPUT_BYTES) {
      throw new ValidationDomainError("L'image ne doit pas dépasser 5 Mo.");
    }

    let metadata: Metadata;
    try {
      metadata = await sharp(rawBuffer).metadata();
    } catch {
      throw new ValidationDomainError("Le fichier envoyé n'est pas une image valide.");
    }

    if (!metadata.format || !SharpAvatarProcessorAdapter.ALLOWED_FORMATS.has(metadata.format)) {
      throw new ValidationDomainError('Format image non supporté (JPEG, PNG ou WebP requis).');
    }

    const basePipeline = sharp(rawBuffer).rotate();

    const [clearImageData, blurMediumData, blurStrongData] = await Promise.all([
      basePipeline
        .clone()
        .resize(720, 720, { fit: 'cover', position: 'centre' })
        .webp({ quality: 82 })
        .toBuffer(),
      basePipeline
        .clone()
        .resize(120, 120, { fit: 'cover', position: 'centre' })
        .blur(12)
        .webp({ quality: 70 })
        .toBuffer(),
      basePipeline
        .clone()
        .resize(64, 64, { fit: 'cover', position: 'centre' })
        .blur(18)
        .webp({ quality: 65 })
        .toBuffer(),
    ]);

    return {
      mimeType: 'image/webp',
      clearImageData,
      blurMediumData,
      blurStrongData,
    };
  }

  async toNotificationJpeg(imageBuffer: Buffer): Promise<Buffer> {
    return sharp(imageBuffer)
      .resize(256, 256, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: 85 })
      .toBuffer();
  }
}
