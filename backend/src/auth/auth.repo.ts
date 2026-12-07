import { Inject, Injectable } from '@nestjs/common';
import { Kysely } from 'kysely';
import { Database, KYSELY_DB, SessionRecord, UserRecord } from '../db/db';

export interface CreateSessionInput {
  user_id: string;
  token_hash: string;
  expires_at: Date;
}

@Injectable()
export class AuthRepo {
  constructor(@Inject(KYSELY_DB) private readonly db: Kysely<Database>) {}

  async createSession(input: CreateSessionInput): Promise<SessionRecord> {
    return this.db
      .insertInto('sessions')
      .values(input)
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async findUserByValidTokenHash(
    token_hash: string,
  ): Promise<UserRecord | undefined> {
    return this.db
      .selectFrom('sessions')
      .innerJoin('users', 'users.id', 'sessions.user_id')
      .select([
        'users.id',
        'users.google_id',
        'users.email',
        'users.name',
        'users.avatar_url',
        'users.created_at',
      ])
      .where('sessions.token_hash', '=', token_hash)
      .where('sessions.expires_at', '>', new Date())
      .executeTakeFirst();
  }

  async deleteByTokenHash(token_hash: string): Promise<void> {
    await this.db
      .deleteFrom('sessions')
      .where('token_hash', '=', token_hash)
      .execute();
  }

  async pruneExpiredForUser(user_id: string): Promise<void> {
    await this.db
      .deleteFrom('sessions')
      .where('user_id', '=', user_id)
      .where('expires_at', '<=', new Date())
      .execute();
  }
}
