import 'dotenv/config';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { FileMigrationProvider, Migrator } from 'kysely';
import { createKysely } from './db';

async function runMigrations(): Promise<void> {
  const db = createKysely();

  const migrator = new Migrator({
    db,
    provider: new FileMigrationProvider({
      fs,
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
      } else if (item.status === 'Error') {
        console.error(`Migration "${item.migrationName}" failed.`);
      }
    }

    if (error) {
      console.error('Migration failed:', error);
      process.exitCode = 1;
    }
  } finally {
    await db.destroy();
  }
}

void runMigrations();
