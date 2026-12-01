import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsString,
  Length,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { AppException } from '../../src/common/errors/app.exception.js';

class ProbeAddressDto {
  @IsString()
  @Length(1, 80)
  city: string;
}

export class ProbeCreateDto {
  @IsString()
  @Length(1, 50)
  title: string;

  @ValidateNested()
  @Type(() => ProbeAddressDto)
  address: ProbeAddressDto;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(10)
  quantity?: number;
}

export const SECRET_IN_ERROR =
  'internal-detail SELECT * FROM users WHERE password=hunter2';

/** Test-only routes exercising the error pipeline; mounted by createTestApp({ extra }). */
@Controller('test-probe')
export class TestProbeController {
  @Post('echo')
  @HttpCode(200)
  echo(@Body() body: ProbeCreateDto): ProbeCreateDto {
    return body;
  }

  @Get('boom')
  boom(): never {
    throw new Error(SECRET_IN_ERROR);
  }

  @Post('boom')
  boomWithBody(): never {
    throw new Error(SECRET_IN_ERROR);
  }

  @Get('conflict')
  conflict(): never {
    throw new AppException(
      409,
      'PROBE_CONFLICT',
      'The probe is already in that state.',
    );
  }

  @Get('db-down')
  databaseDown(): never {
    throw Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:3000'), {
      code: 'ECONNREFUSED',
    });
  }

  @Get('ok')
  ok(): { ok: true } {
    return { ok: true };
  }
}
