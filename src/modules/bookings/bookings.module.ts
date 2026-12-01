import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CategoriesModule } from '../categories/categories.module.js';
import { BookingNotifier } from './booking.mail.js';
import { BookingsController } from './bookings.controller.js';
import { BookingsService } from './bookings.service.js';
import { Booking } from './entities/booking.entity.js';

/** Renters' bookings (request to book, pay at pick-up). */
@Module({
  imports: [TypeOrmModule.forFeature([Booking]), CategoriesModule],
  controllers: [BookingsController],
  providers: [BookingsService, BookingNotifier],
  exports: [BookingsService],
})
export class BookingsModule {}
