"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
exports.default = handler;
const dotenv_1 = require("dotenv");
const core_1 = require("@nestjs/core");
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const helmet_1 = __importDefault(require("helmet"));
const app_module_1 = require("./app.module");
const signaling_gateway_1 = require("./rooms/signaling.gateway");
if (!process.env.VERCEL)
    (0, dotenv_1.config)();
const { frontendOrigin: resolveFrontendOrigin } = require('../../signal/origin.js');
const REQUIRED_ENV_VARS = ['DATABASE_URL', 'GOOGLE_CLIENT_ID', 'SIGNALING_SECRET'];
function validateEnv() {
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
async function createApp() {
    const { frontendOrigin, port } = validateEnv();
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    app.setGlobalPrefix('api');
    if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
        app.set('trust proxy', 1);
    }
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
        const writes = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
        if (writes && req.headers.origin?.replace(/\/+$/, '') !== frontendOrigin) {
            res.status(403).json({ message: 'Forbidden origin' });
            return;
        }
        next();
    });
    return { app, port };
}
let initialization;
async function initializeHandler() {
    const { app } = await createApp();
    await app.init();
    return app.getHttpAdapter().getInstance();
}
async function handler(req, res) {
    try {
        initialization ??= initializeHandler().catch((error) => {
            initialization = undefined;
            throw error;
        });
        const handle = await initialization;
        handle(req, res);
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