"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DbModule = exports.KYSELY_DB = void 0;
exports.createKysely = createKysely;
const common_1 = require("@nestjs/common");
const kysely_1 = require("kysely");
const pg_1 = require("pg");
exports.KYSELY_DB = Symbol('KYSELY_DB');
function createKysely() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
        throw new Error('DATABASE_URL environment variable is required');
    }
    return new kysely_1.Kysely({
        dialect: new kysely_1.PostgresDialect({
            pool: new pg_1.Pool({
                connectionString,
                max: 10,
                ssl: true,
            }),
        }),
    });
}
let DbModule = class DbModule {
    db;
    constructor(db) {
        this.db = db;
    }
    async onModuleDestroy() {
        await this.db.destroy();
    }
};
exports.DbModule = DbModule;
exports.DbModule = DbModule = __decorate([
    (0, common_1.Global)(),
    (0, common_1.Module)({
        providers: [
            {
                provide: exports.KYSELY_DB,
                useFactory: () => createKysely(),
            },
        ],
        exports: [exports.KYSELY_DB],
    }),
    __param(0, (0, common_1.Inject)(exports.KYSELY_DB)),
    __metadata("design:paramtypes", [kysely_1.Kysely])
], DbModule);
//# sourceMappingURL=db.js.map