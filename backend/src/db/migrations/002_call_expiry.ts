import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>) {
  await sql`alter table rooms
    add column call_expires_at timestamptz,
    add column call_members text[] not null default '{}'`.execute(db);
}

export async function down(db: Kysely<unknown>) {
  await sql`alter table rooms drop column call_expires_at, drop column call_members`.execute(db);
}
