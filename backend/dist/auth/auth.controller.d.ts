import { Response } from 'express';
import { type AuthenticatedRequest } from './auth.guard';
import { AuthService, PublicUser } from './auth.service';
interface GoogleLoginBody {
    idToken?: unknown;
}
export declare class AuthController {
    private readonly authService;
    constructor(authService: AuthService);
    googleLogin(body: GoogleLoginBody, res: Response): Promise<{
        user: PublicUser;
    }>;
    logout(req: AuthenticatedRequest, res: Response): Promise<{
        ok: boolean;
    }>;
    me(req: AuthenticatedRequest): {
        user: PublicUser;
    };
}
export {};
