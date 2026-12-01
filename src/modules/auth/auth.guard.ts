import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator.js';
import { AppException } from '../../common/errors/app.exception.js';
import { AppConfig } from '../../config/app-config.js';
import { AuthService } from './auth.service.js';
import { verifyAccessToken } from './crypto/access-token.js';
import type { User } from './entities/user.entity.js';

declare module 'express' {
  interface Request {
    /** The signed-in user, set by AuthGuard on non-public routes. */
    user?: User;
  }
}

/**
 * Deny-by-default authentication (constitution IV): every route needs a valid bearer access token
 * unless it (or its controller) is `@Public()`. The user and roles are loaded from the database on
 * each request, so a suspension or role change takes effect at once.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;

    const claims = token
      ? verifyAccessToken(token, this.config.jwt.secret)
      : null;
    const user = claims ? await this.auth.findActiveUser(claims.sub) : null;
    if (!user) {
      http
        .getResponse<Response>()
        .setHeader(
          'WWW-Authenticate',
          token ? 'Bearer error="invalid_token"' : 'Bearer',
        );
      throw new AppException(401, 'UNAUTHORIZED', 'Log in to continue.');
    }
    req.user = user;
    return true;
  }
}
