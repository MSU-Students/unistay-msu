import { PartialType } from '@nestjs/mapped-types';
import { CreateDisputeDto } from './create-dispute.dto';
import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { DisputeStatus } from '../entities/dispute.entity';

export class UpdateDisputeDto extends PartialType(CreateDisputeDto) {
  @ApiProperty({ enum: DisputeStatus, required: false })
  @IsOptional()
  @IsEnum(DisputeStatus)
  status?: DisputeStatus;
}
