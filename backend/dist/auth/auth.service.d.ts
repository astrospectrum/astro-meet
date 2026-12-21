import { AuthRepo } from './auth.repo';
export interface PublicUser {
    id: string;
    email: string;
    name: string;
    avatarUrl: string | null;
}
export declare class AuthService {
    private readonly authRepo;
    private readonly googleClientId;
    private readonly oauthClient;
    constructor(authRepo: AuthRepo);
    verifyGoogleAndCreateSession(idToken: unknown): Promise<{
        user: PublicUser;
        rawToken: string;
        expiresAt: Date;
    }>;
    getUserBySessionToken(rawToken: unknown): Promise<PublicUser | null>;
    logout(rawToken: unknown): Promise<void>;
    private hashToken;
    private toPublicUser;
}
