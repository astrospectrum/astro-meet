import type { IncomingMessage, ServerResponse } from 'node:http';
import { NestExpressApplication } from '@nestjs/platform-express';
export declare function createApp(): Promise<{
    app: NestExpressApplication;
    port: number;
}>;
export default function handler(req: IncomingMessage, res: ServerResponse): Promise<void>;
