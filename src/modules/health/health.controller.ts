import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { HealthCheckService, TypeOrmHealthIndicator } from '@nestjs/terminus';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator.js';
import { AppException } from '../../common/errors/app.exception.js';
import { ApiProblemResponses } from '../../common/swagger/api-problem-responses.decorator.js';
import { LivenessDto, ReadinessDto } from './dto/health.dto.js';

/** Probes for orchestrators and load balancers (FR-027, FR-028). Public and never throttled. */
@Public()
@SkipThrottle()
@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly database: TypeOrmHealthIndicator,
  ) {}

  @Get('live')
  @ApiOperation({
    summary: 'Liveness: the process can serve requests (no dependency checks).',
  })
  @ApiOkResponse({ type: LivenessDto })
  live(): LivenessDto {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiOperation({
    summary:
      'Readiness: the database is reachable and the API is not shutting down.',
  })
  @ApiOkResponse({ type: ReadinessDto })
  @ApiProblemResponses(503)
  async ready(): Promise<ReadinessDto> {
    try {
      await this.health.check([
        () => this.database.pingCheck('database').withTimeout(1000),
      ]);
    } catch {
      // Terminus' own body lists connection details; answer with a safe, contract-shaped problem.
      throw new AppException(
        503,
        'SERVICE_UNAVAILABLE',
        'Not ready: a required dependency is unavailable.',
      );
    }
    return { status: 'ok', checks: { database: 'up' } };
  }
}
