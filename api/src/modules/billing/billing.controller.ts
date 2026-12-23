import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  UseGuards,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { BillingService } from './billing.service';
import { UtilitySplitterService } from './utility-splitter.service';
import {
  CalculateUtilitySplitDto,
  CreateInvoiceDto,
  RecordPaymentDto,
  UpdateInvoiceDto,
} from './dto/billing.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/role.enum';
import { User } from '../users/entities/user.entity';
import { FinanceSummaryQueryDto, FinanceSummaryResponseDto } from './dto/finance.dto';

@ApiTags('Billing & Utility Splitting')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('billing')
export class BillingController {
  constructor(
    private readonly billingService: BillingService,
    private readonly utilitySplitter: UtilitySplitterService,
) {}

  @Get('invoices')
  @ApiOperation({ summary: 'List all invoices for tenant or property manager' })
  @ApiQuery({ name: 'startDate', required: false, type: String, description: 'Filter by start date', example: '2023-01-01' })
  @ApiQuery({ name: 'endDate', required: false, type: String, description: 'Filter by end date', example: '2023-12-31' })
  async getInvoices(@CurrentUser() user: User,  @Query () startDate?: string, @Query () endDate?: string) {
    if (user.role === Role.STUDENT) {
      return this.billingService.findAllInvoices(user.id, startDate, endDate);
    }
    return this.billingService.findAllInvoices(undefined, startDate, endDate);
  }

  @Get('payments/unassigned')
  @Roles(Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'List unassigned payments for anomaly review' })
  async getUnassignedPayments() {
    return this.billingService.findUnassignedPayments();
  }

  @Get('invoices/:id')
  @ApiOperation({ summary: 'Get invoice details with payments' })
  async getInvoiceById(@Param('id') id: string, @CurrentUser() user: User) {
    return this.billingService.findInvoiceById(
      id,
      user.role === Role.STUDENT ? user.id : undefined,
    );
  }

  @Post('invoices')
  @Roles(Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'Generate a new invoice with rent & utilities' })
  async createInvoice(
    @Body() dto: CreateInvoiceDto,
    @CurrentUser() user: User,
  ) {
    return this.billingService.createInvoice(dto, user);
  }
  @Patch('invoices/:id')
  @Roles(Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'Edit an unpaid invoice and recalculate its total' })
async updateInvoice(
  @Param('id') id: string,
  @Body() dto: UpdateInvoiceDto,
  @CurrentUser() user: User,
) {
  return this.billingService.updateInvoice(id, dto, user);
}
  @Post('invoices/:id/void')
  @Roles(Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'Void an unpaid invoice without deleting its record' })
async voidInvoice(
  @Param('id') id: string,
  @CurrentUser() user: User,
) {
  return this.billingService.voidInvoice(id, user);
}

  @Post('payments')
  @Roles(Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN, Role.STUDENT)
  @ApiOperation({ summary: 'Record a payment against an invoice (online or synced offline)' })
  async recordPayment(
    @Body() dto: RecordPaymentDto,
    @CurrentUser() user: User,
  ) {
    return this.billingService.recordPayment(dto, user);
  }

  @Post('utility-splitter/calculate')
  @ApiOperation({ summary: 'Calculate equitable utility breakdown' })
  async calculateSplit(@Body() dto: CalculateUtilitySplitDto) {
    return this.utilitySplitter.calculateEqualSplit({
      totalElectric: dto.totalElectricBill,
      totalWater: dto.totalWaterBill,
      occupantCount: dto.occupantCount,
    });
  }

  // Admin financial summary endpoint
  @Get('admin/summary')
  @Roles(Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'Admin financial summary: collected, outstanding, overdue with filters and anomalies' })
  async getFinancialSummary(@Query() query: FinanceSummaryQueryDto): Promise<FinanceSummaryResponseDto> {
    return this.billingService.getFinancialSummary(query);
  }
}
