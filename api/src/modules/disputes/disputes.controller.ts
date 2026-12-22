import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { DisputesService } from './disputes.service';
import { CreateDisputeDto } from './dto/create-dispute.dto';
import { UpdateDisputeDto } from './dto/update-dispute.dto';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/role.enum';
import { User } from '../users/entities/user.entity';
import { DisputeStatus } from './entities/dispute.entity';

@ApiTags('Disputes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('disputes')
export class DisputesController {
  constructor(private readonly disputesService: DisputesService) {}

  @Post()
  @Roles(Role.STUDENT)
  @ApiOperation({ summary: 'Post a dispute' })
  create(
    @Body() createDisputeDto: CreateDisputeDto,
    @CurrentUser() user: User,
  ) {
    return this.disputesService.create(createDisputeDto, user);
  }

  @Get()
  findAll(@CurrentUser() user: User) {
    return this.disputesService.findAll(user);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: User) {
    return this.disputesService.findOne(id, user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a dispute' })
  update(
    @Param('id') id: string,
    @Body() updateDisputeDto: UpdateDisputeDto,
    @CurrentUser() user: User,
  ) {
    return this.disputesService.update(id, updateDisputeDto, user);
  }

  @Patch(':id/status')
  @Roles(Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'Update dispute status' })
  updateStatus(
    @Param('id') id: string,
    @Body('status') status: DisputeStatus,
    @CurrentUser() user: User,
  ) {
    return this.disputesService.updateStatus(id, status, user);
  }

  @Post(':id/assign/:userId')
  @Roles(Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'Assign a dispute to a user' })
  assign(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @CurrentUser() user: User,
  ) {
    return this.disputesService.assign(id, userId, user);
  }

  @Delete(':id')
  @Roles(Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'Remove a dispute' })
  remove(@Param('id') id: string) {
    return this.disputesService.remove(id);
  }
}
