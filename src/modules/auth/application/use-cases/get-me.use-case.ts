import { UnauthorizedDomainError } from '../../../../shared/domain/domain-error';
import { AccountSuspendedOrDisabledError } from '../../domain/errors/auth.errors';
import { IUserAccountRepository } from '../../domain/ports/user-account.repository.port';
import { AuthUserOutput, GetMeInput } from '../dtos/auth.dtos';
import { AuthUserMapper } from '../mappers/auth-user.mapper';

export class GetMeUseCase {
  constructor(private readonly userAccounts: IUserAccountRepository) {}

  async execute(input: GetMeInput): Promise<AuthUserOutput> {
    const user = await this.userAccounts.findById(input.userId);
    if (!user) {
      throw new UnauthorizedDomainError('UNAUTHORIZED', 'Authentification requise ou expirée.');
    }

    if (user.isDisabled()) {
      throw new AccountSuspendedOrDisabledError();
    }

    return AuthUserMapper.toOutput(user);
  }
}
