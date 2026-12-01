import type { INestApplication, Type } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { PageMetaDto } from '../pagination/page.dto.js';
import { PaginationQueryDto } from '../pagination/pagination-query.dto.js';
import { FieldErrorDto, ProblemDetailsDto } from './problem-details.dto.js';

/** Version of the shared contract this API implements (../shared/contracts/openapi.yaml). */
export const CONTRACT_VERSION = '0.10.0';
export const DOCS_PATH = 'api/docs';
export const DOCS_JSON_PATH = 'api/docs-json';

/** Shared shapes registered even before an endpoint uses them (FR-013). */
const sharedModels: readonly Type[] = [
  ProblemDetailsDto,
  FieldErrorDto,
  PaginationQueryDto,
  PageMetaDto,
];

/** Interactive docs at /api/docs and the JSON document at /api/docs-json (FR-012, FR-013). */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Rentivo API')
    .setDescription(
      'REST API for the Rentivo rental marketplace (web and mobile clients). ' +
        'Errors use RFC 9457 Problem Details; lists use page/pageSize pagination. ' +
        'See shared/contracts/api-conventions.md.',
    )
    .setVersion(CONTRACT_VERSION)
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'bearerAuth',
    )
    .build();

  const documentFactory = () => {
    const document = SwaggerModule.createDocument(app, config, {
      extraModels: [...sharedModels],
    });
    // setup() serves the document outside Nest's router; list its own route explicitly.
    document.paths[`/${DOCS_JSON_PATH}`] = {
      get: {
        tags: ['docs'],
        summary: 'This OpenAPI document',
        responses: { '200': { description: 'The OpenAPI document' } },
      },
    };
    return document;
  };

  SwaggerModule.setup(DOCS_PATH, app, documentFactory, {
    jsonDocumentUrl: DOCS_JSON_PATH,
    yamlDocumentUrl: 'api/docs-yaml',
    customSiteTitle: 'Rentivo API',
  });
}
