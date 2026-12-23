import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Property, Unit } from './entities/property.entity';
import { Application, Lease } from './entities/application.entity';
import { HousingService } from './housing.service';
import { HousingController } from './housing.controller';
import { ApplicationDocument } from './entities/application-document.entity';
import { StorageService } from '../storage/storage.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Property,
      Unit,
      Application,
      Lease,
      ApplicationDocument,
    ]),
    ConfigModule,
  ],
  providers: [HousingService, StorageService],
  controllers: [HousingController],
  exports: [HousingService],
})
export class HousingModule {}
