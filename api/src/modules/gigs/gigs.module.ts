import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Gig, GigApplication } from './entities/gig.entity';
import { GigActivityLog } from './entities/gig-activity-log.entity';
import { GigsAdminController } from './gigs-admin.controller';
import { GigsComplianceService } from './gigs-compliance.service';
import { GigsService } from './gigs.service';
import { GigsController } from './gigs.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Gig, GigApplication, GigActivityLog])],
  providers: [GigsService, GigsComplianceService],
  controllers: [GigsController, GigsAdminController],
  exports: [GigsService],
})
export class GigsModule {}
