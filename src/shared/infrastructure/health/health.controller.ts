import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/public.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

export interface HealthStatusDto {
  status: 'ok' | 'degraded';
  database: 'up' | 'down';
  redis: 'up' | 'down';
  timestamp: string;
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({
    operationId: 'health_getStatus',
    summary: "Vérification de santé de l'API, PostgreSQL et Redis",
  })
  @ApiResponse({
    status: 200,
    description: 'Service opérationnel',
  })
  async getStatus(): Promise<HealthStatusDto> {
    const [dbUp, redisUp] = await Promise.all([this.prisma.ping(), this.redis.ping()]);

    return {
      status: dbUp && redisUp ? 'ok' : 'degraded',
      database: dbUp ? 'up' : 'down',
      redis: redisUp ? 'up' : 'down',
      timestamp: new Date().toISOString(),
    };
  }
}
