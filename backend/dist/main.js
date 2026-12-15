"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
exports.default = handler;
if (!process.env.VERCEL) {
    try {
        const dotenvModule = 'dotenv';
        require(dotenvModule).config();
    }
    catch {
    }
}
const core_1 = require("@nestjs/core");
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const helmet_1 = __importDefault(require("helmet"));
const app_module_1 = require("./app.module");
const signaling_gateway_1 = require("./rooms/signaling.gateway");
const REQUIRED_ENV_VARS = [
    'DATABASE_URL',
    'GOOGLE_CLIENT_ID',
    'SIGNALING_SECRET',
    'FRONTEND_URL',
];
function validateEnv() {
    for (const key of REQUIRED_ENV_VARS) {
        if (!process.env[key] || !process.env[key].trim()) {
            throw new Error(`Missing required environment variable: ${key}`);
        }
    }
    const rawPort = process.env.PORT;
    const port = rawPort ? Number(rawPort) : 3000;
    if (!Number.isInteger(port) || port <= 0) {
        throw new Error('PORT must be a valid positive integer');
    }
    return {
        frontendOrigin: process.env.FRONTEND_URL.trim().replace(/\/+$/, ''),
        port,
    };
}
async function createApp() {
    const { frontendOrigin, port } = validateEnv();
    const app = await core_1.NestFactory.create(app_module_1.AppModule, {
        rawBody: true,
    });
    app.setGlobalPrefix('api');
    if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
        app.set('trust proxy', 1);
    }
    app.useBodyParser('json', {
        type: ['application/json', 'application/webhook+json'],
    });
    app.use((0, helmet_1.default)());
    app.use((0, cookie_parser_1.default)());
    app.enableCors({
        origin: frontendOrigin,
        credentials: true,
    });
    if (!process.env.VERCEL) {
        app.get(signaling_gateway_1.SignalingGateway).attach(app.getHttpServer(), frontendOrigin);
    }
    app.use((req, res, next) => {
        const path = req.path.replace(/\/+$/, '');
        const isStateChanging = req.method === 'POST' ||
            req.method === 'PUT' ||
            req.method === 'PATCH' ||
            req.method === 'DELETE';
        if (isStateChanging) {
            const originHeader = req.headers.origin;
            const normalizedOrigin = typeof originHeader === 'string'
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
let cachedHandler = null;
async function handler(req, res) {
    try {
        if (!cachedHandler) {
            const { app } = await createApp();
            await app.init();
            cachedHandler = app.getHttpAdapter().getInstance();
        }
        cachedHandler(req, res);
    }
    catch (err) {
        console.error('Handler failed:', err);
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ message: 'Internal server error' }));
    }
}
async function bootstrap() {
    const { app, port } = await createApp();
    await app.listen(port);
}
if (!process.env.VERCEL) {
    void bootstrap().catch((err) => {
        console.error('Bootstrap failed:', err);
        process.exit(1);
    });
}
//# sourceMappingURL=main.js.map