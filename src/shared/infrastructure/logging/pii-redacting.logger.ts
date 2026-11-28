import { Injectable, LoggerService, Optional } from '@nestjs/common';

const REDACTED = '[REDACTED]';

const SENSITIVE_KEYS = new Set<string>([
  'password',
  'passwordhash',
  'currentpassword',
  'newpassword',
  'token',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'cookie',
  'setcookie',
  'email',
  'phone',
  'phonee164',
  'birthdate',
  'textresponse',
  'body',
  'content',
  'details',
  'secret',
  'apikey',
  'otp',
  'codehash',
]);

export type LogWriter = (line: string, isError: boolean) => void;

@Injectable()
export class PiiRedactingLogger implements LoggerService {
  private readonly isProduction: boolean;
  private readonly writer: LogWriter;

  constructor(@Optional() writer?: LogWriter, @Optional() nodeEnv?: string) {
    this.isProduction = (nodeEnv ?? process.env.NODE_ENV) === 'production';
    this.writer =
      writer ??
      ((line: string, isError: boolean) => {
        if (isError) {
          process.stderr.write(`${line}\n`);
        } else {
          process.stdout.write(`${line}\n`);
        }
      });
  }

  log(message: unknown, ...optionalParams: unknown[]): void {
    this.emit('info', message, optionalParams);
  }

  error(message: unknown, ...optionalParams: unknown[]): void {
    this.emit('error', message, optionalParams);
  }

  warn(message: unknown, ...optionalParams: unknown[]): void {
    this.emit('warn', message, optionalParams);
  }

  debug(message: unknown, ...optionalParams: unknown[]): void {
    this.emit('debug', message, optionalParams);
  }

  verbose(message: unknown, ...optionalParams: unknown[]): void {
    this.emit('verbose', message, optionalParams);
  }

  redact(value: unknown, seen = new WeakSet<object>()): unknown {
    if (value === null || value === undefined) {
      return value;
    }

    if (typeof value === 'string') {
      return this.redactString(value);
    }

    if (typeof value === 'number' || typeof value === 'boolean') {
      return value;
    }

    if (value instanceof Date) {
      return value.toISOString();
    }

    if (value instanceof Error) {
      return {
        name: value.name,
        message: this.redactString(value.message),
      };
    }

    if (Array.isArray(value)) {
      if (seen.has(value)) {
        return '[Circular]';
      }
      seen.add(value);
      return value.map((item) => this.redact(item, seen));
    }

    if (typeof value === 'object') {
      if (seen.has(value)) {
        return '[Circular]';
      }
      seen.add(value);
      const result: Record<string, unknown> = {};
      for (const [key, entryVal] of Object.entries(value as Record<string, unknown>)) {
        if (this.isSensitiveKey(key)) {
          result[key] = REDACTED;
        } else {
          result[key] = this.redact(entryVal, seen);
        }
      }
      return result;
    }

    return String(value);
  }

  private isSensitiveKey(key: string): boolean {
    const normalized = key.replace(/[-_]/g, '').toLowerCase();
    return SENSITIVE_KEYS.has(normalized);
  }

  private redactString(input: string): string {
    return input
      .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, `Bearer ${REDACTED}`)
      .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, REDACTED)
      .replace(/\+[1-9]\d{6,14}\b/g, REDACTED)
      .replace(
        /\b(password|passwordHash|token|accessToken|refreshToken|authorization|secret|apiKey)\b(\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi,
        `$1$2${REDACTED}`,
      );
  }

  private emit(
    level: 'info' | 'warn' | 'error' | 'debug' | 'verbose',
    message: unknown,
    optionalParams: unknown[],
  ): void {
    const timestamp = new Date().toISOString();
    const { context, meta } = this.extractParams(optionalParams);

    const record: Record<string, unknown> = {
      timestamp,
      level,
      ...(context ? { context } : {}),
      message: this.redact(message),
      ...(meta.length === 1
        ? { meta: this.redact(meta[0]) }
        : meta.length > 1
          ? { meta: this.redact(meta) }
          : {}),
    };

    const line = this.isProduction ? JSON.stringify(record) : JSON.stringify(record);

    this.writer(line, level === 'error');
  }

  private extractParams(optionalParams: unknown[]): {
    context?: string;
    meta: unknown[];
  } {
    if (optionalParams.length === 0) {
      return { meta: [] };
    }
    const last = optionalParams[optionalParams.length - 1];
    if (typeof last === 'string') {
      return {
        context: last,
        meta: optionalParams.slice(0, -1),
      };
    }
    return { meta: optionalParams };
  }
}
