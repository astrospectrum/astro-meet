import { Kysely } from 'kysely';
import { Database, UserRecord } from '../db/db';
export interface UpsertGoogleUserInput {
    google_id: string;
    email: string;
    name: string;
    avatar_url: string | null;
}
export declare class UsersRepo {
    private readonly db;
    constructor(db: Kysely<Database>);
    findById(id: string): Promise<UserRecord | undefined>;
    upsertGoogleUser(input: UpsertGoogleUserInput): Promise<UserRecord>;
}
