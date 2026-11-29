import { InvalidMessageBodyError } from '../errors/chat.errors';

export class MessageBody {
  static readonly MIN_LENGTH = 1;
  static readonly MAX_LENGTH = 2000;

  private constructor(public readonly value: string) {}

  static create(raw: string): MessageBody {
    if (typeof raw !== 'string') {
      throw new InvalidMessageBodyError();
    }

    const trimmed = raw.trim();
    if (trimmed.length < MessageBody.MIN_LENGTH || trimmed.length > MessageBody.MAX_LENGTH) {
      throw new InvalidMessageBodyError();
    }

    return new MessageBody(trimmed);
  }
}
