import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, type Repository } from 'typeorm';
import { AppException } from '../../common/errors/app.exception.js';
import { AffiliateApplication } from '../auth/entities/affiliate-application.entity.js';
import type {
  AffiliateApplicationDto,
  CreateAffiliateApplicationDto,
} from './dto/affiliate-application.dto.js';

const UNIQUE_VIOLATION = '23505';

const toDto = (application: AffiliateApplication): AffiliateApplicationDto => ({
  id: application.id,
  status: application.status,
  promotionalChannels: application.promotionalChannels,
  websiteUrl: application.websiteUrl,
  createdAt: application.createdAt.toISOString(),
});

/** Affiliate program applications (master spec §7). An admin approves them later. */
@Injectable()
export class AffiliatesService {
  constructor(
    @InjectRepository(AffiliateApplication)
    private readonly applications: Repository<AffiliateApplication>,
  ) {}

  /** Submits the user's application (PENDING). One per user: a second one is 409. */
  async apply(
    userId: string,
    input: CreateAffiliateApplicationDto,
  ): Promise<AffiliateApplicationDto> {
    try {
      const application = await this.applications.save(
        this.applications.create({
          userId,
          promotionalChannels: input.promotionalChannels,
          websiteUrl: input.websiteUrl ?? null,
        }),
      );
      return toDto(application);
    } catch (error) {
      const code =
        error instanceof QueryFailedError
          ? (error.driverError as { code?: string } | undefined)?.code
          : undefined;
      if (code === UNIQUE_VIOLATION) {
        throw new AppException(
          409,
          'AFFILIATE_APPLICATION_EXISTS',
          'You have already applied to the affiliate program.',
        );
      }
      throw error;
    }
  }

  /** The user's application, or 404 when they never applied. */
  async findMine(userId: string): Promise<AffiliateApplicationDto> {
    const application = await this.applications.findOne({ where: { userId } });
    if (!application) {
      throw new AppException(
        404,
        'AFFILIATE_APPLICATION_NOT_FOUND',
        'You have not applied to the affiliate program yet.',
      );
    }
    return toDto(application);
  }
}
