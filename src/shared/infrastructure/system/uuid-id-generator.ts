import { randomUUID } from 'crypto';
import { Injectable } from '@nestjs/common';
import { IIdGenerator } from '../../domain/ports/id-generator.port';

@Injectable()
export class UuidIdGenerator implements IIdGenerator {
  nextUuid(): string {
    return randomUUID();
  }
}
