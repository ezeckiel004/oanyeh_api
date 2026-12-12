import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { Request, Response } from 'express';
import { DomainError } from '../../domain/domain-error';
import { PiiRedactingLogger } from '../logging/pii-redacting.logger';
import { captureServerException } from '../observability/sentry';

export interface ApiErrorResponse {
  statusCode: number;
  errorCode: string;
  message: string;
  details: Record<string, unknown>;
  timestamp: string;
  requestId: string;
}

type RequestWithId = Request & { requestId?: string };

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: PiiRedactingLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithId>();

    const requestId = this.resolveRequestId(request);
    const timestamp = new Date().toISOString();

    const mapped = this.mapException(exception);

    this.logger.error(
      {
        event: 'http.exception',
        requestId,
        method: request.method,
        path: request.originalUrl ?? request.url,
        statusCode: mapped.statusCode,
        errorCode: mapped.errorCode,
        ...(mapped.statusCode >= 500 && exception instanceof Error
          ? {
              errorName: exception.name,
              errorMessage: this.formatErrorMessage(exception),
            }
          : {}),
      },
      GlobalExceptionFilter.name,
    );

    if (mapped.statusCode >= 500) {
      captureServerException(exception, {
        requestId,
        method: request.method,
        path: request.originalUrl ?? request.url,
        statusCode: mapped.statusCode,
      });
    }

    const payload: ApiErrorResponse = {
      statusCode: mapped.statusCode,
      errorCode: mapped.errorCode,
      message: mapped.message,
      details: mapped.details,
      timestamp,
      requestId,
    };

    response.status(mapped.statusCode).json(payload);
  }

  private formatErrorMessage(error: Error): string {
    const parts: string[] = [];
    const code = (error as Error & { code?: unknown }).code;
    if (typeof code === 'string' && code.length > 0) {
      parts.push(`[${code}]`);
    }
    if (error.message) {
      parts.push(error.message);
    }
    if (error instanceof AggregateError && Array.isArray(error.errors) && error.errors.length > 0) {
      const nested = error.errors
        .map((inner) => {
          if (inner instanceof Error) {
            const innerCode = (inner as Error & { code?: unknown }).code;
            return `${typeof innerCode === 'string' ? `[${innerCode}] ` : ''}${inner.message}`;
          }
          return String(inner);
        })
        .join(' | ');
      parts.push(`AggregateError(${nested})`);
    }
    return parts.join(' ').trim() || error.name;
  }

  private resolveRequestId(request: RequestWithId): string {
    if (request.requestId) {
      return request.requestId;
    }
    const headerVal = request.headers['x-request-id'];
    if (typeof headerVal === 'string' && headerVal.trim().length > 0) {
      return headerVal.trim();
    }
    if (Array.isArray(headerVal) && headerVal[0]) {
      return headerVal[0];
    }
    return 'unknown';
  }

  private mapException(exception: unknown): {
    statusCode: number;
    errorCode: string;
    message: string;
    details: Record<string, unknown>;
  } {
    if (exception instanceof DomainError) {
      return {
        statusCode: exception.statusCode,
        errorCode: exception.errorCode,
        message: exception.message,
        details: exception.details ?? {},
      };
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const rawResponse = exception.getResponse();

      if (typeof rawResponse === 'object' && rawResponse !== null) {
        const body = rawResponse as Record<string, unknown>;
        const explicitErrorCode = typeof body.errorCode === 'string' ? body.errorCode : undefined;
        const rawMessage = body.message;

        if (Array.isArray(rawMessage)) {
          return {
            statusCode,
            errorCode: explicitErrorCode ?? 'VALIDATION_ERROR',
            message: 'Certains champs sont invalides.',
            details: { validationErrors: rawMessage },
          };
        }

        const message =
          typeof rawMessage === 'string' ? rawMessage : this.defaultMessageForStatus(statusCode);

        return {
          statusCode,
          errorCode: explicitErrorCode ?? this.defaultErrorCodeForStatus(statusCode),
          message,
          details:
            typeof body.details === 'object' && body.details !== null
              ? (body.details as Record<string, unknown>)
              : {},
        };
      }

      return {
        statusCode,
        errorCode: this.defaultErrorCodeForStatus(statusCode),
        message:
          typeof rawResponse === 'string' ? rawResponse : this.defaultMessageForStatus(statusCode),
        details: {},
      };
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      errorCode: 'INTERNAL_ERROR',
      message: 'Une erreur interne est survenue.',
      details: {},
    };
  }

  private defaultErrorCodeForStatus(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
      case HttpStatus.UNPROCESSABLE_ENTITY:
        return 'VALIDATION_ERROR';
      case HttpStatus.UNAUTHORIZED:
        return 'UNAUTHORIZED';
      case HttpStatus.FORBIDDEN:
        return 'FORBIDDEN';
      case HttpStatus.NOT_FOUND:
        return 'NOT_FOUND';
      case HttpStatus.CONFLICT:
        return 'CONFLICT';
      case HttpStatus.TOO_MANY_REQUESTS:
        return 'RATE_LIMIT_EXCEEDED';
      default:
        return status >= 500 ? 'INTERNAL_ERROR' : 'HTTP_ERROR';
    }
  }

  private defaultMessageForStatus(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
      case HttpStatus.UNPROCESSABLE_ENTITY:
        return 'Certains champs sont invalides.';
      case HttpStatus.UNAUTHORIZED:
        return 'Authentification requise ou expirée.';
      case HttpStatus.FORBIDDEN:
        return "Vous n'avez pas accès à cette ressource.";
      case HttpStatus.NOT_FOUND:
        return 'Ressource introuvable.';
      case HttpStatus.CONFLICT:
        return "Conflit d'état métier.";
      case HttpStatus.TOO_MANY_REQUESTS:
        return 'Trop de requêtes. Veuillez réessayer plus tard.';
      default:
        return 'Une erreur interne est survenue.';
    }
  }
}
