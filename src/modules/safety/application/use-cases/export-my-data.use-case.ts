import { IClock } from '../../../../shared/domain/ports/clock.port';
import {
  AccountNotFoundForSafetyError,
  AccountSuspendedForSafetyError,
} from '../../domain/errors/safety.errors';
import { ISafetyDataExportRepository } from '../../domain/ports/safety-data-export.repository.port';
import { ExportMyDataInput, UserDataExportOutput } from '../dtos/safety.dtos';
import { SafetyExportMapper } from '../mappers/safety-export.mapper';

export class ExportMyDataUseCase {
  constructor(
    private readonly dataExportRepository: ISafetyDataExportRepository,
    private readonly clock: IClock,
  ) {}

  async execute(input: ExportMyDataInput): Promise<UserDataExportOutput> {
    const bundle = await this.dataExportRepository.findUserExportBundle(input.userId);
    if (!bundle) {
      throw new AccountNotFoundForSafetyError();
    }

    if (bundle.account.status === 'DELETED') {
      throw new AccountSuspendedForSafetyError('Ce compte a été supprimé.');
    }

    return SafetyExportMapper.toOutput(bundle, this.clock.now());
  }
}
