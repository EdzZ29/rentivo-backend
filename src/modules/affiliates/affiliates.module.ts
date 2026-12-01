import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AffiliateApplication } from '../auth/entities/affiliate-application.entity.js';
import { AffiliatesController } from './affiliates.controller.js';
import { AffiliatesService } from './affiliates.service.js';

/** Affiliate program: applications for now; referrals, commissions and payouts come later. */
@Module({
  imports: [TypeOrmModule.forFeature([AffiliateApplication])],
  controllers: [AffiliatesController],
  providers: [AffiliatesService],
})
export class AffiliatesModule {}
