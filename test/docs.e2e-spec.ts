import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { load as loadYaml } from 'js-yaml';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './setup/create-test-app.js';

describe('API documentation (FR-012, FR-013)', () => {
  describe('when enabled', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      app = await createTestApp({ env: { SWAGGER_ENABLED: 'true' } });
    });

    afterAll(async () => {
      await app.close();
    });

    it('serves the interactive docs at /api/docs', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/docs/')
        .expect(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      expect(res.text).toContain('swagger');
    });

    it('serves the OpenAPI document with the health endpoints and shared shapes', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const document = res.body as {
        paths: Record<string, unknown>;
        components: {
          schemas: Record<string, unknown>;
          securitySchemes: Record<string, unknown>;
        };
      };
      expect(Object.keys(document.paths)).toEqual(
        expect.arrayContaining([
          '/api/v1/health/live',
          '/api/v1/health/ready',
          '/api/docs-json',
        ]),
      );
      expect(Object.keys(document.components.schemas)).toEqual(
        expect.arrayContaining([
          'ProblemDetailsDto',
          'FieldErrorDto',
          'PaginationQueryDto',
          'PageMetaDto',
        ]),
      );
      expect(document.components.securitySchemes).toHaveProperty('bearerAuth');
    });

    it('documents every endpoint of the shared contract with its responses (constitution I)', async () => {
      const contract = loadYaml(
        readFileSync(
          resolve(
            import.meta.dirname,
            '..',
            '..',
            'shared',
            'contracts',
            'openapi.yaml',
          ),
          'utf8',
        ),
      ) as {
        info: { version: string };
        paths: Record<
          string,
          Record<string, { responses: Record<string, unknown> }>
        >;
      };
      const document = (
        await request(app.getHttpServer()).get('/api/docs-json').expect(200)
      ).body as {
        info: { version: string };
        paths: Record<
          string,
          Record<string, { responses: Record<string, unknown> }>
        >;
      };
      expect(document.info.version).toBe(contract.info.version);
      const drift: string[] = [];
      for (const [path, operations] of Object.entries(contract.paths)) {
        const documented = document.paths[`/api/v1${path}`];
        if (!documented) {
          drift.push(`missing path ${path}`);
          continue;
        }
        for (const [method, operation] of Object.entries(operations)) {
          const live = documented[method];
          if (!live) {
            drift.push(`missing ${method.toUpperCase()} ${path}`);
            continue;
          }
          for (const status of Object.keys(operation.responses)) {
            if (!(status in live.responses))
              drift.push(
                `${method.toUpperCase()} ${path}: response ${status} not documented`,
              );
          }
        }
      }
      expect(drift).toEqual([]);
    });
  });

  describe('when disabled (production default)', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      app = await createTestApp({ env: { SWAGGER_ENABLED: 'false' } });
    });

    afterAll(async () => {
      await app.close();
    });

    it('does not serve the docs', async () => {
      await request(app.getHttpServer()).get('/api/docs/').expect(404);
      await request(app.getHttpServer()).get('/api/docs-json').expect(404);
    });
  });
});
