import { Kysely } from 'kysely';
import { Database, UserRecord } from '../db/db';
export interface UpsertGoogleUserInput {
    google_id: string;
    email: string;
    name: string;
    avatar_url: string | null;
}
export interface CreateSessionInput {
    user_id: string;
    token_hash: string;
    expires_at: Date;
}
export declare class AuthRepo {
    private readonly db;
    constructor(db: Kysely<Database>);
    upsertGoogleUser(input: UpsertGoogleUserInput): Promise<UserRecord>;
    createSession(input: CreateSessionInput): Promise<void>;
    findUserByValidTokenHash(token_hash: string): Promise<UserRecord | undefined>;
    deleteByTokenHash(token_hash: string): Promise<void>;
    pruneExpiredForUser(user_id: string): Promise<void>;
}
