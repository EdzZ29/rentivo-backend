import { ConsoleLogger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request, { type Response } from 'supertest';
import { REDACTED_KEYS } from '../src/common/logging/logger.factory.js';
import { createTestApp } from './setup/create-test-app.js';
import { TestProbeController } from './setup/test-probe.controller.js';

const expectProblem = (res: Response, status: number, code: string) => {
  expect(res.status).toBe(status);
  expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
  expect(res.body).toMatchObject({
    type: `https://rentivo.app/problems/${code.toLowerCase().replace(/_/g, '-')}`,
    status,
    code,
    title: expect.any(String),
    instance: expect.stringMatching(/^\//),
  });
  expect(res.body.traceId).toBe(res.headers['x-request-id']);
};

describe('error responses (US2, SC-003)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp({
      extra: { controllers: [TestProbeController] },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('serves routes under /api/v1', async () => {
    await http().get('/api/v1/test-probe/ok').expect(200, { ok: true });
  });

  it('returns NOT_FOUND for an unknown path', async () => {
    expectProblem(await http().get('/api/v1/nope'), 404, 'NOT_FOUND');
  });

  it('returns NOT_FOUND for the removed sample route', async () => {
    expectProblem(await http().get('/api/v1'), 404, 'NOT_FOUND');
    expectProblem(await http().get('/'), 404, 'NOT_FOUND');
  });

  it('returns NOT_FOUND for unversioned paths', async () => {
    expectProblem(await http().get('/api/test-probe/ok'), 404, 'NOT_FOUND');
  });

  it('omits the query string from instance', async () => {
    const res = await http().get('/api/v1/nope?email=someone@example.com');
    expect(res.body.instance).toBe('/api/v1/nope');
  });

  it('returns MALFORMED_REQUEST for invalid JSON', async () => {
    const res = await http()
      .post('/api/v1/test-probe/echo')
      .set('content-type', 'application/json')
      .send('{"title": ');
    expectProblem(res, 400, 'MALFORMED_REQUEST');
  });

  it('returns PAYLOAD_TOO_LARGE above the body limit', async () => {
    const res = await http()
      .post('/api/v1/test-probe/echo')
      .set('content-type', 'application/json')
      .send(JSON.stringify({ title: 'x'.repeat(1_100_000) }));
    expectProblem(res, 413, 'PAYLOAD_TOO_LARGE');
  });

  it('returns VALIDATION_ERROR with one entry per invalid field', async () => {
    const res = await http()
      .post('/api/v1/test-probe/echo')
      .send({ title: '', address: { city: 5 }, quantity: 11 });
    expectProblem(res, 422, 'VALIDATION_ERROR');
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'title', code: expect.any(String) }),
        expect.objectContaining({
          field: 'address.city',
          code: 'INVALID_TYPE',
        }),
        expect.objectContaining({ field: 'quantity', code: 'OUT_OF_RANGE' }),
      ]),
    );
  });

  it('rejects null for an optional field instead of ignoring it', async () => {
    const res = await http()
      .post('/api/v1/test-probe/echo')
      .send({ title: 'ok', address: { city: 'Cebu' }, quantity: null });
    expectProblem(res, 422, 'VALIDATION_ERROR');
    const fields = (res.body.errors as Array<{ field: string }>).map(
      (e) => e.field,
    );
    expect(fields.length).toBeGreaterThan(0);
    expect(new Set(fields)).toEqual(new Set(['quantity']));
  });

  it('rejects unknown fields, including nested ones', async () => {
    const res = await http()
      .post('/api/v1/test-probe/echo')
      .send({
        title: 'ok',
        address: { city: 'Cebu', zip: '6000' },
        isAdmin: true,
      });
    expectProblem(res, 422, 'VALIDATION_ERROR');
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'isAdmin', code: 'UNKNOWN_FIELD' }),
        expect.objectContaining({
          field: 'address.zip',
          code: 'UNKNOWN_FIELD',
        }),
      ]),
    );
  });

  it('accepts a valid body', async () => {
    const body = { title: 'ok', address: { city: 'Cebu' }, quantity: 2 };
    await http().post('/api/v1/test-probe/echo').send(body).expect(200, body);
  });

  it('passes through the code of an AppException', async () => {
    const res = await http().get('/api/v1/test-probe/conflict');
    expectProblem(res, 409, 'PROBE_CONFLICT');
    expect(res.body.detail).toBe('The probe is already in that state.');
  });

  it('returns SERVICE_UNAVAILABLE when the database cannot be reached', async () => {
    expectProblem(
      await http().get('/api/v1/test-probe/db-down'),
      503,
      'SERVICE_UNAVAILABLE',
    );
  });

  it('returns a generic INTERNAL_ERROR without leaking details', async () => {
    const res = await http().get('/api/v1/test-probe/boom');
    expectProblem(res, 500, 'INTERNAL_ERROR');
    expect(res.text).not.toContain('SELECT');
    expect(res.text).not.toContain('hunter2');
    expect(res.text).not.toContain('at ');
  });

  describe('trace id', () => {
    it('reuses a well-formed X-Request-Id', async () => {
      const res = await http()
        .get('/api/v1/nope')
        .set('X-Request-Id', 'abc-123');
      expect(res.headers['x-request-id']).toBe('abc-123');
      expect(res.body.traceId).toBe('abc-123');
    });

    it('replaces a malformed X-Request-Id', async () => {
      const res = await http()
        .get('/api/v1/nope')
        .set('X-Request-Id', 'bad id with spaces');
      expect(res.headers['x-request-id']).not.toBe('bad id with spaces');
      expect(res.body.traceId).toBe(res.headers['x-request-id']);
    });

    it('is present on successful responses too', async () => {
      const res = await http().get('/api/v1/test-probe/ok');
      expect(res.headers['x-request-id']).toEqual(expect.any(String));
    });
  });
});

describe('log redaction (FR-022, SC-008)', () => {
  let app: NestExpressApplication;
  const output: string[] = [];
  const writes: Array<typeof process.stdout.write> = [];

  beforeAll(async () => {
    const capture =
      (original: typeof process.stdout.write) =>
      (chunk: string | Uint8Array, ...rest: unknown[]): boolean => {
        output.push(
          typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString(),
        );
        return (original as (...args: unknown[]) => boolean)(chunk, ...rest);
      };
    writes.push(
      process.stdout.write.bind(process.stdout),
      process.stderr.write.bind(process.stderr),
    );
    process.stdout.write = capture(writes[0]) as typeof process.stdout.write;
    process.stderr.write = capture(writes[1]) as typeof process.stderr.write;

    app = await createTestApp({
      extra: { controllers: [TestProbeController] },
      logger: new ConsoleLogger({
        json: true,
        logLevels: ['log', 'warn', 'error', 'fatal'],
        redact: REDACTED_KEYS,
      }),
    });
  });

  afterAll(async () => {
    await app.close();
    process.stdout.write = writes[0];
    process.stderr.write = writes[1];
  });

  it('never logs passwords, tokens, cookies or authorization headers', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/test-probe/boom')
      .set('Authorization', 'Bearer token-value-abc123')
      .set('Cookie', 'rentivo_refresh=cookie-value-xyz789')
      .send({ password: 'pw-value-456', refreshToken: 'refresh-value-def' })
      .expect(500);

    const logs = output.join('');
    expect(logs).toContain('request failed'); // the error was logged...
    for (const secret of [
      'token-value-abc123',
      'cookie-value-xyz789',
      'pw-value-456',
      'refresh-value-def',
    ]) {
      expect(logs).not.toContain(secret); // ...without any secret
    }
  });

  it('masks redacted keys in structured log params', () => {
    const logger = new ConsoleLogger({ json: true, redact: REDACTED_KEYS });
    logger.log({
      message: 'login attempt',
      email: 'a@b.c',
      password: 'pw-structured-1',
      headers: { authorization: 'Bearer t-2' },
    });
    const logs = output.join('');
    expect(logs).toContain('[REDACTED]');
    expect(logs).not.toContain('pw-structured-1');
    expect(logs).not.toContain('Bearer t-2');
  });

  it('logs one structured entry per request with method, path, status, duration and trace id', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/test-probe/ok?secret=q')
      .set('X-Request-Id', 'log-check-1');
    const line = output.find(
      (chunk) =>
        chunk.includes('log-check-1') && chunk.includes('request completed'),
    );
    expect(line).toBeDefined();
    const entry = JSON.parse(line!) as {
      message: Record<string, unknown> | string;
    };
    const payload =
      typeof entry.message === 'object'
        ? entry.message
        : (entry as unknown as Record<string, unknown>);
    expect(JSON.stringify(payload)).toContain('"path":"/api/v1/test-probe/ok"');
    expect(line).not.toContain('secret=q');
    expect(line).toMatch(/"status":200/);
    expect(line).toMatch(/"durationMs":/);
  });
});
