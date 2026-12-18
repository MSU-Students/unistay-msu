import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { User } from '../users/entities/user.entity';
import {
  GigActivityQueryDto,
  GigModerationReasonDto,
  ResolveGigDisputeDto,
} from './dto/gigs-admin.dto';
import { GigsComplianceService } from './gigs-compliance.service';

@ApiTags('Gig Compliance Administration')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.UNIVERSITY_ADMIN)
@Controller('gigs/admin')
export class GigsAdminController {
  constructor(
    private readonly gigsComplianceService: GigsComplianceService,
  ) {}

  @Get('compliance-report/export')
  @ApiOperation({ summary: 'Download the gig compliance report as CSV' })
  async exportComplianceReport(@Res() response: Response): Promise<void> {
    const csv =
      await this.gigsComplianceService.exportComplianceReportCsv();
    response.status(200);
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader(
      'Content-Disposition',
      'attachment; filename="gig-compliance-report.csv"',
    );
    response.send(csv);
  }

  @Get('compliance-report')
  @ApiOperation({ summary: 'Get all-time gig compliance totals' })
  getComplianceReport() {
    return this.gigsComplianceService.getComplianceReport();
  }

  @Get('activity')
  @ApiOperation({ summary: 'List gig moderation activity' })
  getActivityHistory(@Query() query: GigActivityQueryDto) {
    return this.gigsComplianceService.getActivityHistory(query);
  }

  @Post(':gigId/flag')
  @ApiOperation({ summary: 'Flag a gig' })
  flagGig(
    @Param('gigId', ParseUUIDPipe) gigId: string,
    @CurrentUser() admin: User,
    @Body() dto: GigModerationReasonDto = new GigModerationReasonDto(),
  ) {
    return this.gigsComplianceService.flagGig(gigId, admin, dto.reason);
  }

  @Delete(':gigId/flag')
  @ApiOperation({ summary: 'Remove a gig flag' })
  unflagGig(
    @Param('gigId', ParseUUIDPipe) gigId: string,
    @CurrentUser() admin: User,
  ) {
    return this.gigsComplianceService.unflagGig(gigId, admin);
  }

  @Post(':gigId/dispute')
  @ApiOperation({ summary: 'Open a dispute for a gig' })
  openDispute(
    @Param('gigId', ParseUUIDPipe) gigId: string,
    @CurrentUser() admin: User,
    @Body() dto: GigModerationReasonDto = new GigModerationReasonDto(),
  ) {
    return this.gigsComplianceService.openDispute(gigId, admin, dto.reason);
  }

  @Post(':gigId/dispute/resolve')
  @ApiOperation({ summary: 'Resolve an open gig dispute' })
  resolveDispute(
    @Param('gigId', ParseUUIDPipe) gigId: string,
    @CurrentUser() admin: User,
    @Body() dto: ResolveGigDisputeDto = new ResolveGigDisputeDto(),
  ) {
    return this.gigsComplianceService.resolveDispute(
      gigId,
      admin,
      dto.resolutionNotes,
    );
  }
}
