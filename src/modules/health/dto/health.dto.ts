import { ApiProperty } from '@nestjs/swagger';

/** GET /api/v1/health/live (contracts/openapi.yaml). */
export class LivenessDto {
  @ApiProperty({ enum: ['ok'], example: 'ok' })
  status: 'ok';
}

export class ReadinessChecksDto {
  @ApiProperty({ enum: ['up'], example: 'up' })
  database: 'up';
}

/** GET /api/v1/health/ready (contracts/openapi.yaml). */
export class ReadinessDto {
  @ApiProperty({ enum: ['ok'], example: 'ok' })
  status: 'ok';

  @ApiProperty({ type: ReadinessChecksDto })
  checks: ReadinessChecksDto;
}
