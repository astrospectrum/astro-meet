import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../backend/dist/main';

let cachedHandler:
  | ((req: IncomingMessage, res: ServerResponse) => void)
  | null = null;

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (!cachedHandler) {
    const { app } = await createApp();
    await app.init();
    cachedHandler = app.getHttpAdapter().getInstance() as (
      req: IncomingMessage,
      res: ServerResponse,
    ) => void;
  }
  cachedHandler(req, res);
}
