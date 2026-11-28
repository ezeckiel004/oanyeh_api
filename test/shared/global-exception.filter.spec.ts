import { ArgumentsHost, BadRequestException, HttpStatus } from '@nestjs/common';
import { ForbiddenDomainError } from '../../src/shared/domain/domain-error';
import { GlobalExceptionFilter } from '../../src/shared/infrastructure/filters/global-exception.filter';
import { PiiRedactingLogger } from '../../src/shared/infrastructure/logging/pii-redacting.logger';

function createMockHost(headers: Record<string, string> = {}, requestId?: string) {
  const jsonMock = jest.fn();
  const statusMock = jest.fn().mockReturnValue({ json: jsonMock });

  const request = {
    method: 'GET',
    url: '/api/v1/test',
    originalUrl: '/api/v1/test',
    headers,
    requestId,
  };

  const response = {
    status: statusMock,
  };

  const host = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;

  return { host, statusMock, jsonMock };
}

describe('GlobalExceptionFilter (ApiErrorResponse)', () => {
  let logger: PiiRedactingLogger;
  let filter: GlobalExceptionFilter;

  beforeEach(() => {
    logger = new PiiRedactingLogger(() => undefined, 'test');
    filter = new GlobalExceptionFilter(logger);
  });

  it('formats DomainError into strict ApiErrorResponse', () => {
    const { host, statusMock, jsonMock } = createMockHost(
      {},
      '7f3c8b2a-91d4-4c0f-8b1a-2c5f9b4a1012',
    );

    const err = new ForbiddenDomainError(
      'TIER_NOT_REVEALED',
      'Les réponses seront révélées dès que vous aurez tous les deux terminé ce palier.',
      { tierNumber: 1 },
    );

    filter.catch(err, host);

    expect(statusMock).toHaveBeenCalledWith(403);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
        errorCode: 'TIER_NOT_REVEALED',
        message: 'Les réponses seront révélées dès que vous aurez tous les deux terminé ce palier.',
        details: { tierNumber: 1 },
        requestId: '7f3c8b2a-91d4-4c0f-8b1a-2c5f9b4a1012',
        timestamp: expect.any(String),
      }),
    );
  });

  it('maps Nest ValidationPipe BadRequestException array to VALIDATION_ERROR', () => {
    const { host, statusMock, jsonMock } = createMockHost({
      'x-request-id': 'req-validation-1',
    });

    const err = new BadRequestException(['email must be an email', 'password is too short']);
    filter.catch(err, host);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        errorCode: 'VALIDATION_ERROR',
        message: 'Certains champs sont invalides.',
        details: {
          validationErrors: ['email must be an email', 'password is too short'],
        },
        requestId: 'req-validation-1',
      }),
    );
  });

  it('masks unknown errors as 500 INTERNAL_ERROR without exposing stacktrace or PII', () => {
    const { host, statusMock, jsonMock } = createMockHost();

    filter.catch(new Error('DB connection error with secret password=12345'), host);

    expect(statusMock).toHaveBeenCalledWith(500);
    const payload = jsonMock.mock.calls[0][0] as Record<string, unknown>;
    expect(payload.statusCode).toBe(500);
    expect(payload.errorCode).toBe('INTERNAL_ERROR');
    expect(payload.message).toBe('Une erreur interne est survenue.');
    expect(payload.details).toEqual({});
    expect(JSON.stringify(payload)).not.toContain('12345');
    expect(JSON.stringify(payload)).not.toContain('stack');
  });
});
