import { Kysely } from 'kysely';
import { Database, SessionRecord, UserRecord } from '../db/db';
export interface CreateSessionInput {
    user_id: string;
    token_hash: string;
    expires_at: Date;
}
export declare class AuthRepo {
    private readonly db;
    constructor(db: Kysely<Database>);
    createSession(input: CreateSessionInput): Promise<SessionRecord>;
    findUserByValidTokenHash(token_hash: string): Promise<UserRecord | undefined>;
    deleteByTokenHash(token_hash: string): Promise<void>;
    pruneExpiredForUser(user_id: string): Promise<void>;
}
