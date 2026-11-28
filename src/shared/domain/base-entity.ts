export abstract class BaseEntity<TId = string> {
  protected constructor(public readonly id: TId) {}

  equals(other?: BaseEntity<TId> | null): boolean {
    if (!other) {
      return false;
    }
    if (this === other) {
      return true;
    }
    return this.id === other.id;
  }
}
