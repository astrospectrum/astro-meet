import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { AuthService, PublicUser } from './auth.service';

export interface AuthenticatedRequest extends Request {
  user?: PublicUser;
  rawBody?: Buffer;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = req.cookies?.session;
    const user = await this.authService.getUserBySessionToken(token);
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    req.user = user;
    return true;
  }
}

@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = req.cookies?.session;
    const user = await this.authService.getUserBySessionToken(token);
    if (user) {
      req.user = user;
    }
    return true;
  }
}
