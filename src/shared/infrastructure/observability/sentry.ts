import * as Sentry from '@sentry/node';

let sentryInitialized = false;

export function initSentryIfConfigured(): void {
  if (sentryInitialized) {
    return;
  }
  const dsn = process.env.SENTRY_DSN?.trim();
  if (!dsn) {
    return;
  }

  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? 'production',
    tracesSampleRate: 0.1,
  });
  sentryInitialized = true;
}

export function captureServerException(
  error: unknown,
  context: { requestId?: string; method?: string; path?: string; statusCode?: number },
): void {
  if (!sentryInitialized) {
    return;
  }

  Sentry.withScope((scope) => {
    if (context.requestId) {
      scope.setTag('requestId', context.requestId);
    }
    if (context.method) {
      scope.setTag('httpMethod', context.method);
    }
    if (context.path) {
      scope.setTag('httpPath', context.path);
    }
    if (typeof context.statusCode === 'number') {
      scope.setTag('statusCode', String(context.statusCode));
    }
    Sentry.captureException(error);
  });
}
