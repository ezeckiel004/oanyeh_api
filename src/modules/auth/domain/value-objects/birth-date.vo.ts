import { ValidationDomainError } from '../../../../shared/domain/domain-error';

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export class BirthDate {
  private constructor(
    private readonly utcDate: Date,
    private readonly isoString: string,
  ) {}

  static fromIsoDateString(raw: string): BirthDate {
    const match = ISO_DATE_PATTERN.exec(raw.trim());
    if (!match) {
      throw new ValidationDomainError('La date de naissance doit être au format AAAA-MM-JJ.');
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    const candidate = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
    if (
      Number.isNaN(candidate.getTime()) ||
      candidate.getUTCFullYear() !== year ||
      candidate.getUTCMonth() !== month - 1 ||
      candidate.getUTCDate() !== day
    ) {
      throw new ValidationDomainError('La date de naissance fournie est invalide.');
    }

    return new BirthDate(candidate, `${match[1]}-${match[2]}-${match[3]}`);
  }

  static fromDate(date: Date): BirthDate {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + 1;
    const day = date.getUTCDate();
    const normalized = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
    const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return new BirthDate(normalized, iso);
  }

  getUtcYear(): number {
    return this.utcDate.getUTCFullYear();
  }

  getUtcMonth(): number {
    return this.utcDate.getUTCMonth();
  }

  getUtcDay(): number {
    return this.utcDate.getUTCDate();
  }

  toDate(): Date {
    return new Date(this.utcDate.getTime());
  }

  toIsoDateString(): string {
    return this.isoString;
  }
}
