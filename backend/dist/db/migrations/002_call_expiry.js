"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.up = up;
exports.down = down;
const kysely_1 = require("kysely");
async function up(db) {
    await (0, kysely_1.sql) `alter table rooms
    add column call_expires_at timestamptz,
    add column call_members text[] not null default '{}'`.execute(db);
}
async function down(db) {
    await (0, kysely_1.sql) `alter table rooms drop column call_expires_at, drop column call_members`.execute(db);
}
//# sourceMappingURL=002_call_expiry.js.map