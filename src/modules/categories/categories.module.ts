import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CategoriesController } from './categories.controller.js';
import { CategoriesService } from './categories.service.js';
import { CategoryAttribute } from './entities/category-attribute.entity.js';
import { CategoryBookingField } from './entities/category-booking-field.entity.js';
import { Category } from './entities/category.entity.js';

/** Categories and their attribute definitions (data-driven, master spec §5). */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Category,
      CategoryAttribute,
      CategoryBookingField,
    ]),
  ],
  controllers: [CategoriesController],
  providers: [CategoriesService],
  exports: [TypeOrmModule, CategoriesService],
})
export class CategoriesModule {}
