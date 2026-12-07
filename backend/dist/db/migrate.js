"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const node_fs_1 = require("node:fs");
const path = __importStar(require("node:path"));
const kysely_1 = require("kysely");
const db_1 = require("./db");
async function runMigrations() {
    const db = (0, db_1.createKysely)();
    const migrator = new kysely_1.Migrator({
        db,
        provider: new kysely_1.FileMigrationProvider({
            fs: node_fs_1.promises,
            path,
            migrationFolder: path.join(__dirname, 'migrations'),
        }),
        migrationTableName: 'migrations',
        migrationLockTableName: 'migrations_lock',
    });
    try {
        const { error, results } = await migrator.migrateToLatest();
        for (const item of results ?? []) {
            if (item.status === 'Success') {
                console.log(`Migration "${item.migrationName}" applied successfully.`);
            }
            else if (item.status === 'Error') {
                console.error(`Migration "${item.migrationName}" failed.`);
            }
        }
        if (error) {
            console.error('Migration failed:', error);
            process.exitCode = 1;
        }
    }
    finally {
        await db.destroy();
    }
}
void runMigrations();
//# sourceMappingURL=migrate.js.map