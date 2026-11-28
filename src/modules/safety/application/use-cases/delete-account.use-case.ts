import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../../../shared/domain/ports/domain-event-bus.port';
import { AccountDeletedEvent } from '../../../../shared/events/account.events';
import {
  AccountDeletedOrUnavailableError,
  InvalidCurrentPasswordError,
} from '../../domain/errors/safety.errors';
import { AccountAnonymizer } from '../../domain/policies/account-anonymizer';
import { IPasswordVerifierPort } from '../../domain/ports/password-verifier.port';
import { ISafetyAccountRepository } from '../../domain/ports/safety-account.repository.port';
import { ISafetyUnitOfWork } from '../../domain/ports/safety-unit-of-work.port';
import { DeleteAccountInput } from '../dtos/safety.dtos';

export class DeleteAccountUseCase {
  constructor(
    private readonly accountRepository: ISafetyAccountRepository,
    private readonly unitOfWork: ISafetyUnitOfWork,
    private readonly passwordVerifier: IPasswordVerifierPort,
    private readonly eventBus: IDomainEventBus,
    private readonly clock: IClock,
  ) {}

  async execute(input: DeleteAccountInput): Promise<void> {
    AccountAnonymizer.assertValidConfirmation(input.confirmationText);

    const account = await this.accountRepository.findAccountById(input.userId);
    if (!account || account.status === 'DELETED') {
      throw new AccountDeletedOrUnavailableError();
    }

    const passwordMatches = await this.passwordVerifier.verify(
      input.currentPassword,
      account.passwordHash,
    );
    if (!passwordMatches) {
      throw new InvalidCurrentPasswordError();
    }

    const now = this.clock.now();
    const anonymizedUser = AccountAnonymizer.buildAnonymizedUser(account.id, now);
    const anonymizedProfile = AccountAnonymizer.buildAnonymizedProfile();

    const closedRelations = await this.unitOfWork.runInTransaction(async (ctx) => {
      await ctx.accounts.revokeAllRefreshTokens(account.id, now);
      await ctx.accounts.deleteVerificationCodes(account.id);
      await ctx.accounts.deleteUserConsents(account.id);
      await ctx.accounts.deleteDailySuggestionsForUser(account.id);
      await ctx.accounts.anonymizeUser(account.id, anonymizedUser);
      await ctx.accounts.anonymizeProfileIfExists(account.id, anonymizedProfile);
      return ctx.accounts.closeActiveRelationsForDeletedUser(account.id, now);
    });

    await this.eventBus.publish(
      new AccountDeletedEvent(
        {
          userId: account.id,
          affectedMatchIds: closedRelations.affectedMatchIds,
          affectedJourneyIds: closedRelations.affectedJourneyIds,
          affectedConversationIds: closedRelations.affectedConversationIds,
        },
        undefined,
        now,
      ),
    );
  }
}
