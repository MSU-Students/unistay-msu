import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { GigStatus } from '../entities/gig.entity';
import {
  GigFlagAdminAction,
  GigFlagReason,
  GigFlagStatus,
} from '../entities/gig-flag.entity';

export class CreateGigDto {
  @ApiProperty({ example: 'Need someone to pick up biology book from CNSM Library' })
  @IsString()
  title: string;

  @ApiProperty({ example: 'Drop off at 2nd floor Alumni Dormitory room 204. Need today before 5pm.' })
  @IsString()
  description: string;

  @ApiProperty({ example: 'Errands & Delivery' })
  @IsString()
  category: string;

  @ApiProperty({ example: 150 })
  @IsNumber()
  compensationAmount: number;

  @ApiPropertyOptional({ example: 'CNSM to Alumni Dorm' })
  @IsOptional()
  @IsString()
  locationNote?: string;
}

export class ApplyForGigDto {
  @ApiPropertyOptional({ example: 'I am in CNSM right now and can deliver in 15 mins.' })
  @IsOptional()
  @IsString()
  pitch?: string;
}

export class UpdateGigStatusDto {
  @ApiProperty({ enum: GigStatus })
  @IsEnum(GigStatus)
  status: GigStatus;
}

export class CreateGigFlagDto {
  @ApiProperty({ enum: GigFlagReason })
  @IsEnum(GigFlagReason)
  reasonCategory: GigFlagReason;

  @ApiPropertyOptional({ maxLength: 1000 })
  @ValidateIf((dto: CreateGigFlagDto) => dto.details !== undefined)
  @IsString()
  @MaxLength(1000)
  details?: string;
}

export class GigFlagQueueQueryDto {
  @ApiPropertyOptional({ enum: GigFlagReason })
  @IsOptional()
  @IsEnum(GigFlagReason)
  reason?: GigFlagReason;

  @ApiPropertyOptional({ enum: GigFlagStatus })
  @IsOptional()
  @IsEnum(GigFlagStatus)
  status?: GigFlagStatus;
}

export class ReviewGigFlagDto {
  @ApiProperty({ enum: GigFlagAdminAction })
  @IsEnum(GigFlagAdminAction)
  action: GigFlagAdminAction;
}
