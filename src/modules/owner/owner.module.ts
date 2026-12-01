import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/categories.module.js';
import { OwnerController } from './owner.controller.js';
import { OwnerService } from './owner.service.js';

/** Owner self-service: public profile and own listings (details, pricing, rental rules). */
@Module({
  imports: [CategoriesModule],
  controllers: [OwnerController],
  providers: [OwnerService],
})
export class OwnerModule {}
