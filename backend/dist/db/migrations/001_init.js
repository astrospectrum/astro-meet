"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.up = up;
exports.down = down;
const kysely_1 = require("kysely");
async function up(db) {
    await db.schema
        .createTable('users')
        .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo((0, kysely_1.sql) `gen_random_uuid()`))
        .addColumn('google_id', 'text', (col) => col.notNull().unique())
        .addColumn('email', 'text', (col) => col.notNull().unique())
        .addColumn('name', 'text', (col) => col.notNull())
        .addColumn('avatar_url', 'text')
        .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo((0, kysely_1.sql) `now()`))
        .execute();
    await db.schema
        .createTable('sessions')
        .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo((0, kysely_1.sql) `gen_random_uuid()`))
        .addColumn('user_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
        .addColumn('token_hash', 'text', (col) => col.notNull().unique())
        .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
        .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo((0, kysely_1.sql) `now()`))
        .execute();
    await db.schema
        .createTable('rooms')
        .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo((0, kysely_1.sql) `gen_random_uuid()`))
        .addColumn('code', 'text', (col) => col.notNull().unique())
        .addColumn('title', 'text')
        .addColumn('type', 'text', (col) => col.notNull().check((0, kysely_1.sql) `type in ('call', 'broadcast')`))
        .addColumn('host_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
        .addColumn('is_live', 'boolean', (col) => col.notNull().defaultTo(true))
        .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo((0, kysely_1.sql) `now()`))
        .execute();
    await db.schema
        .createIndex('idx_sessions_token_hash')
        .on('sessions')
        .column('token_hash')
        .execute();
    await db.schema
        .createIndex('idx_rooms_live_broadcasts')
        .on('rooms')
        .expression((0, kysely_1.sql) `is_live, type, created_at desc`)
        .execute();
}
async function down(db) {
    await db.schema.dropIndex('idx_rooms_live_broadcasts').ifExists().execute();
    await db.schema.dropIndex('idx_sessions_token_hash').ifExists().execute();
    await db.schema.dropTable('rooms').ifExists().execute();
    await db.schema.dropTable('sessions').ifExists().execute();
    await db.schema.dropTable('users').ifExists().execute();
}
//# sourceMappingURL=001_init.js.map