import { IMatchDecisionRepository } from './match-decision.repository.port';
import { IMatchRepository } from './match.repository.port';
import { IUserBlockRepository } from './user-block.repository.port';

export interface MatchingTransactionContext {
  decisions: IMatchDecisionRepository;
  matches: IMatchRepository;
  blocks: IUserBlockRepository;
}

export interface IMatchingUnitOfWork {
  runInTransaction<T>(work: (ctx: MatchingTransactionContext) => Promise<T>): Promise<T>;
}
