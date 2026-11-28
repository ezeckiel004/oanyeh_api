import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { ProfileUserAccount } from '../../domain/entities/profile-user-account';
import { IProfileUserReader } from '../../domain/ports/profile-user-reader.port';

export type ProfilesPrismaClientLike = PrismaService | Prisma.TransactionClient;

export class PrismaProfileUserReader implements IProfileUserReader {
  constructor(private readonly prisma: ProfilesPrismaClientLike) {}

  async findById(userId: string): Promise<ProfileUserAccount | null> {
    const record = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        birthDate: true,
        status: true,
      },
    });
    if (!record) {
      return null;
    }
    return {
      id: record.id,
      birthDate: record.birthDate,
      status: record.status,
    };
  }
}
