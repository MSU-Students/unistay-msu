import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsString, IsNumber, IsOptional } from "class-validator";

export class CreateDisputeDto {
@ApiProperty({ example: 'No Power Light' })
  @IsString()
  title: string;

    @ApiProperty({ example: 'in the dorm number 101' })
  @IsString()
  description: string;

    @ApiProperty({ example: 'General' })
  @IsString()
  category: string;

    @ApiPropertyOptional({ example: 'Dorm 101' })
  @IsOptional()
  @IsString()
  locationNote?: string;
}


