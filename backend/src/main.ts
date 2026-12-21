import { config } from 'dotenv';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { SignalingGateway } from './rooms/signaling.gateway';

if (!process.env.VERCEL) config();

const { frontendOrigin: resolveFrontendOrigin } = require('../../signal/origin.js');
const REQUIRED_ENV_VARS = ['DATABASE_URL', 'GOOGLE_CLIENT_ID', 'SIGNALING_SECRET'] as const;

function validateEnv(): { frontendOrigin: string; port: number } {
  for (const key of REQUIRED_ENV_VARS) {
    if (!process.env[key]?.trim()) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  }

  const rawPort = process.env.PORT;
  const port = rawPort ? Number(rawPort) : 3000;
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error('PORT must be a valid positive integer');
  }

  return {
    frontendOrigin: resolveFrontendOrigin(),
    port,
  };
}

export async function createApp(): Promise<{
  app: NestExpressApplication;
  port: number;
}> {
  const { frontendOrigin, port } = validateEnv();

  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.setGlobalPrefix('api');

  if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
    app.set('trust proxy', 1);
  }

  app.use(helmet());
  app.use(cookieParser());

  app.enableCors({
    origin: frontendOrigin,
    credentials: true,
  });
  // Vercel routes /signal to signal/server.js instead of this Nest gateway.
  if (!process.env.VERCEL) {
    app.get(SignalingGateway).attach(app.getHttpServer(), frontendOrigin);
  }

  app.use((req: Request, res: Response, next: NextFunction) => {
    const writes = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
    if (writes && req.headers.origin?.replace(/\/+$/, '') !== frontendOrigin) {
      res.status(403).json({ message: 'Forbidden origin' });
      return;
    }

    next();
  });

  return { app, port };
}

type HttpHandler = (req: IncomingMessage, res: ServerResponse) => void;
let initialization: Promise<HttpHandler> | undefined;

async function initializeHandler(): Promise<HttpHandler> {
  const { app } = await createApp();
  await app.init();
  return app.getHttpAdapter().getInstance();
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    // Share initialization even when several requests reach a cold instance at once.
    initialization ??= initializeHandler().catch((error) => {
      initialization = undefined;
      throw error;
    });
    const handle = await initialization;
    handle(req, res);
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
