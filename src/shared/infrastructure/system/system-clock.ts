import { Injectable } from '@nestjs/common';
import { IClock } from '../../domain/ports/clock.port';

@Injectable()
export class SystemClock implements IClock {
  now(): Date {
    return new Date();
  }

  todayUtcDateString(): string {
    return this.now().toISOString().slice(0, 10);
  }
}
