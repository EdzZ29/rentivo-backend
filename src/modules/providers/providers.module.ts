import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProviderProfile } from './entities/provider-profile.entity.js';
import { ProvidersController } from './providers.controller.js';
import { ProvidersService } from './providers.service.js';

/** Public provider profiles (individuals and businesses). */
@Module({
  imports: [TypeOrmModule.forFeature([ProviderProfile])],
  controllers: [ProvidersController],
  providers: [ProvidersService],
  exports: [TypeOrmModule, ProvidersService],
})
export class ProvidersModule {}
