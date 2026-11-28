import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { EnvConfig } from './shared/config/env.schema';
import { PiiRedactingLogger } from './shared/infrastructure/logging/pii-redacting.logger';

async function bootstrap(): Promise<void> {
  const logger = new PiiRedactingLogger();
  const app = await NestFactory.create(AppModule, {
    logger,
    bufferLogs: true,
  });

  app.useLogger(logger);
  app.use(helmet());

  const configService = app.get<ConfigService<EnvConfig, true>>(ConfigService);
  const corsOriginsRaw = configService.get('CORS_ORIGINS', { infer: true });
  const corsOrigins = corsOriginsRaw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  app.enableCors({
    origin: corsOrigins.length > 0 ? corsOrigins : true,
    credentials: true,
  });

  app.setGlobalPrefix('api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  app.useWebSocketAdapter(new IoAdapter(app));

  const swaggerEnabled = configService.get('SWAGGER_ENABLED', { infer: true });
  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('OANYEH API')
      .setDescription('Contrat API officiel du MVP OANYEH')
      .setVersion('1.0.0')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
        'bearerAuth',
      )
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document);
  }

  const port = configService.get('PORT', { infer: true });
  await app.listen(port);
  logger.log(`OANYEH API listening on port ${port}`, 'Bootstrap');
}

void bootstrap();
