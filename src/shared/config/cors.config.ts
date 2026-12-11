import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

const LOCAL_DEV_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/i;

/**
 * Checks whether an incoming HTTP `Origin` header is allowed under `CORS_ORIGINS`,
 * permitting loopback and private LAN origins used by Flutter Web local dev servers.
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

  if (LOCAL_DEV_ORIGIN_REGEX.test(origin)) {
    return true;
  }

  return configuredOrigins.includes(origin);
}

/**
 * Builds NestJS CORS configuration with reflected request headers, 24h preflight cache,
 * and `X-Request-Id` exposure.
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
    exposedHeaders: ['X-Request-Id'],
    maxAge: 86400,
    optionsSuccessStatus: 204,
  };
}
