import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

const LOCALHOST_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

/**
 * Checks whether an incoming HTTP `Origin` header is allowed under `CORS_ORIGINS`,
 * permitting loopback origins used by Flutter Web local development servers.
 */
export function isCorsOriginAllowed(origin: string | undefined, corsOriginsRaw: string): boolean {
  if (!origin) {
    return true;
  }

  const configuredOrigins = corsOriginsRaw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0);

  if (configuredOrigins.length === 0 || configuredOrigins.includes('*')) {
    return true;
  }

  if (LOCALHOST_ORIGIN_REGEX.test(origin)) {
    return true;
  }

  return configuredOrigins.includes(origin);
}

/**
 * Builds NestJS CORS configuration including `X-Request-Id` and preflight support.
 */
export function createCorsOptions(corsOriginsRaw: string): CorsOptions {
  return {
    origin: (
      requestOrigin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ): void => {
      callback(null, isCorsOriginAllowed(requestOrigin, corsOriginsRaw));
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'Accept', 'Origin'],
    exposedHeaders: ['X-Request-Id'],
    optionsSuccessStatus: 204,
  };
}
