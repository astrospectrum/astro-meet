import { Inject, Injectable } from '@nestjs/common';
import { Kysely } from 'kysely';
import { Database, KYSELY_DB, UserRecord } from '../db/db';

export interface UpsertGoogleUserInput {
  google_id: string;
  email: string;
  name: string;
  avatar_url: string | null;
}

@Injectable()
export class UsersRepo {
  constructor(@Inject(KYSELY_DB) private readonly db: Kysely<Database>) {}

  async findById(id: string): Promise<UserRecord | undefined> {
    return this.db
      .selectFrom('users')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();
  }

  async upsertGoogleUser(input: UpsertGoogleUserInput): Promise<UserRecord> {
    return this.db
      .insertInto('users')
      .values(input)
      .onConflict((oc) =>
        oc.column('google_id').doUpdateSet({
          email: input.email,
          name: input.name,
          avatar_url: input.avatar_url,
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();
  }
}
