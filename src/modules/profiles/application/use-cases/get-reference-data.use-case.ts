import {
  PROFILE_REFERENCE_INTENTIONS,
  PROFILE_REFERENCE_VALUES,
} from '../../domain/reference/profile-reference-data';
import { ProfileReferenceDataOutput } from '../dtos/profile.dtos';

export class GetReferenceDataUseCase {
  execute(): ProfileReferenceDataOutput {
    return {
      values: PROFILE_REFERENCE_VALUES.map((item) => ({ ...item })),
      intentions: PROFILE_REFERENCE_INTENTIONS.map((item) => ({ ...item })),
    };
  }
}
