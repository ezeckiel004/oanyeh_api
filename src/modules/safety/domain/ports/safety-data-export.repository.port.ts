import { SafetyUserDataExportBundle } from '../entities/safety.types';

export interface ISafetyDataExportRepository {
  findUserExportBundle(userId: string): Promise<SafetyUserDataExportBundle | null>;
}
