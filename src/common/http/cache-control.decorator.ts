import {
  applyDecorators,
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  SetMetadata,
  UseInterceptors,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { type Observable, tap } from 'rxjs';

export const CACHE_CONTROL_KEY = 'rentivo:cacheControl';

/** Sets the Cache-Control header on successful responses only (errors are never cached). */
@Injectable()
export class CacheControlInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const value = this.reflector.getAllAndOverride<string | undefined>(
      CACHE_CONTROL_KEY,
      [context.getHandler(), context.getClass()],
    );
    return next.handle().pipe(
      tap(() => {
        const res = context.switchToHttp().getResponse<Response>();
        if (value && res.statusCode >= 200 && res.statusCode < 300)
          res.setHeader('Cache-Control', value);
      }),
    );
  }
}

/**
 * `@CacheControl('public, max-age=60')` — only for public, non-personalized responses
 * (research R14).
 */
export const CacheControl = (value: string): MethodDecorator & ClassDecorator =>
  applyDecorators(
    SetMetadata(CACHE_CONTROL_KEY, value),
    UseInterceptors(CacheControlInterceptor),
  );
