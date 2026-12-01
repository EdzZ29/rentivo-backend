import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CategoriesModule } from '../categories/categories.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { ListingFee } from './entities/listing-fee.entity.js';
import { ListingImage } from './entities/listing-image.entity.js';
import { ListingPolicy } from './entities/listing-policy.entity.js';
import { Listing } from './entities/listing.entity.js';
import { ListingsController } from './listings.controller.js';
import { ListingsService } from './listings.service.js';
import { LocationsController } from './locations.controller.js';
import { ProviderListingsController } from './provider-listings.controller.js';

/** Public catalog: listings, search, discovery. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Listing,
      ListingImage,
      ListingFee,
      ListingPolicy,
    ]),
    CategoriesModule,
    ProvidersModule,
  ],
  controllers: [
    ListingsController,
    LocationsController,
    ProviderListingsController,
  ],
  providers: [ListingsService],
  exports: [TypeOrmModule, ListingsService],
})
export class ListingsModule {}
