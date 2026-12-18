import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { GigActivityAction } from '../entities/gig-activity-log.entity';

export class GigActivityQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Filter activity by gig UUID' })
  @IsOptional()
  @IsUUID()
  gigId?: string;

  @ApiPropertyOptional({ enum: GigActivityAction })
  @IsOptional()
  @IsEnum(GigActivityAction)
  action?: GigActivityAction;
}

export class GigModerationReasonDto {
  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class ResolveGigDisputeDto {
  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  resolutionNotes?: string;
}
