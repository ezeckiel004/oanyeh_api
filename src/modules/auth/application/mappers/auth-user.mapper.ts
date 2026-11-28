import { UserAccount } from '../../domain/entities/user-account.entity';
import { AuthUserOutput } from '../dtos/auth.dtos';

export class AuthUserMapper {
  static toOutput(user: UserAccount): AuthUserOutput {
    return {
      id: user.id,
      email: user.email.value,
      role: user.role,
      status: user.status,
      emailVerified: user.isEmailVerified(),
      phoneVerified: user.isPhoneVerified(),
      hasCompletedProfile: user.hasCompletedProfile,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
