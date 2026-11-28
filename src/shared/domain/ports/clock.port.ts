export const CLOCK_PORT = Symbol('CLOCK_PORT');

export interface IClock {
  now(): Date;
  todayUtcDateString(): string;
}
