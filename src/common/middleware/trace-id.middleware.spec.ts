import type { NextFunction, Request, Response } from 'express';
import { TRACE_ID_HEADER, traceIdMiddleware } from './trace-id.middleware.js';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function run(incoming?: string) {
  const req = {
    header: (name: string) =>
      name.toLowerCase() === 'x-request-id' ? incoming : undefined,
  } as unknown as Request;
  const headers: Record<string, string> = {};
  const res = {
    setHeader: (name: string, value: string) => (headers[name] = value),
  } as unknown as Response;
  const next = vi.fn() as unknown as NextFunction;
  traceIdMiddleware(req, res, next);
  return { req, headers, next };
}

describe('traceIdMiddleware', () => {
  it('reuses a well-formed incoming request id', () => {
    const { req, headers, next } = run('abc-123.DEF_9');
    expect(req.traceId).toBe('abc-123.DEF_9');
    expect(headers[TRACE_ID_HEADER]).toBe('abc-123.DEF_9');
    expect(next).toHaveBeenCalledOnce();
  });

  it('generates a UUID when none is supplied', () => {
    const { req, headers } = run();
    expect(req.traceId).toMatch(UUID);
    expect(headers[TRACE_ID_HEADER]).toBe(req.traceId);
  });

  it.each([
    ['too long', 'a'.repeat(129)],
    ['unsafe characters', 'abc<script>'],
    ['header injection', 'abc\r\nSet-Cookie: x=1'],
    ['empty', ''],
  ])('replaces an id that is %s', (_, value) => {
    const { req } = run(value);
    expect(req.traceId).toMatch(UUID);
  });
});
