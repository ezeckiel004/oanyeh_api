import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected async shouldSkip(context: ExecutionContext): Promise<boolean> {
    if (process.env.NODE_ENV === 'test' && process.env.ENABLE_THROTTLER_IN_TESTS !== 'true') {
      return true;
    }

    const req = context.switchToHttp().getRequest<{ url?: string; path?: string }>();
    const path = req?.path ?? req?.url ?? '';
    if (path === '/api/v1/health' || path === '/health') {
      return true;
    }

    return false;
  }
}
