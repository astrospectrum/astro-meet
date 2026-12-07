import 'dotenv/config';
import { NestExpressApplication } from '@nestjs/platform-express';
export declare function createApp(): Promise<{
    app: NestExpressApplication;
    port: number;
}>;
