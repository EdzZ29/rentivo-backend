import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of } from 'rxjs';
import { CacheControlInterceptor } from './cache-control.decorator.js';

function run(value: string | undefined, statusCode: number) {
  const headers: Record<string, string> = {};
  const reflector = { getAllAndOverride: () => value } as unknown as Reflector;
  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({
      getResponse: () => ({
        statusCode,
        setHeader: (k: string, v: string) => (headers[k] = v),
      }),
    }),
  } as unknown as ExecutionContext;
  const next: CallHandler = { handle: () => of({ ok: true }) };
  return lastValueFrom(
    new CacheControlInterceptor(reflector).intercept(context, next),
  ).then(() => headers);
}

describe('CacheControlInterceptor', () => {
  it('sets the header on 2xx responses', async () => {
    expect(await run('public, max-age=60', 200)).toEqual({
      'Cache-Control': 'public, max-age=60',
    });
  });

  it('does nothing without metadata', async () => {
    expect(await run(undefined, 200)).toEqual({});
  });

  it('does not cache non-2xx responses', async () => {
    expect(await run('public, max-age=60', 304)).toEqual({});
  });
});
