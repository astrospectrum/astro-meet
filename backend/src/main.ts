if (!process.env.VERCEL) {
  try {
    const dotenvModule = 'dotenv';
    (require(dotenvModule) as { config: () => void }).config();
  } catch {
  }
}
import type { IncomingMessage, ServerResponse } from 'node:http';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { SignalingGateway } from './rooms/signaling.gateway';

const REQUIRED_ENV_VARS = [
  'DATABASE_URL',
  'GOOGLE_CLIENT_ID',
  'SIGNALING_SECRET',
  'FRONTEND_URL',
] as const;

function validateEnv(): { frontendOrigin: string; port: number } {
  for (const key of REQUIRED_ENV_VARS) {
    if (!process.env[key] || !process.env[key]!.trim()) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  }

  const rawPort = process.env.PORT;
  const port = rawPort ? Number(rawPort) : 3000;
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error('PORT must be a valid positive integer');
  }

  return {
    frontendOrigin: process.env.FRONTEND_URL!.trim().replace(/\/+$/, ''),
    port,
  };
}

export async function createApp(): Promise<{
  app: NestExpressApplication;
  port: number;
}> {
  const { frontendOrigin, port } = validateEnv();

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });

  app.setGlobalPrefix('api');

  if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
    app.set('trust proxy', 1);
  }

  app.useBodyParser('json', {
    type: ['application/json', 'application/webhook+json'],
  });

  app.use(helmet());
  app.use(cookieParser());

  app.enableCors({
    origin: frontendOrigin,
    credentials: true,
  });
  if (!process.env.VERCEL) {
    app.get(SignalingGateway).attach(app.getHttpServer(), frontendOrigin);
  }

  app.use((req: Request, res: Response, next: NextFunction) => {
    const path = req.path.replace(/\/+$/, '');
    const isStateChanging =
      req.method === 'POST' ||
      req.method === 'PUT' ||
      req.method === 'PATCH' ||
      req.method === 'DELETE';

    if (isStateChanging) {
      const originHeader = req.headers.origin;
      const normalizedOrigin =
        typeof originHeader === 'string'
          ? originHeader.replace(/\/+$/, '')
          : '';
      if (!normalizedOrigin || normalizedOrigin !== frontendOrigin) {
        res.status(403).json({ message: 'Forbidden origin' });
        return;
      }
    }

    next();
  });

  return { app, port };
}

let cachedHandler:
  | ((req: IncomingMessage, res: ServerResponse) => void)
  | null = null;

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    if (!cachedHandler) {
      const { app } = await createApp();
      await app.init();
      cachedHandler = app.getHttpAdapter().getInstance() as (
        req: IncomingMessage,
        res: ServerResponse,
      ) => void;
    }
    cachedHandler(req, res);
  } catch (err: unknown) {
    console.error('Handler failed:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ message: 'Internal server error' }));
  }
}

async function bootstrap(): Promise<void> {
  const { app, port } = await createApp();
  await app.listen(port);
}

if (!process.env.VERCEL) {
  void bootstrap().catch((err: unknown) => {
    console.error('Bootstrap failed:', err);
    process.exit(1);
  });
}
