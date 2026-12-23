
import {
  Controller,
  Get,
  Post,
  Delete,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  ForbiddenException,
  UploadedFiles,
  UseInterceptors,
  BadRequestException,
  Res,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiConsumes,
  ApiBody,
} from '@nestjs/swagger';
import { Response } from 'express';
import { pipeline } from 'stream/promises';
import { HousingService } from './housing.service';
import {
  AdminApplicationReportQueryDto,
  CreateApplicationDto,
  CreatePropertyDto,
  UpdateApplicationComplianceDto,
  UpdateApplicationStatusDto,
  UpdatePropertyDto,
} from './dto/housing.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/role.enum';
import { User } from '../users/entities/user.entity';
import { StorageUploadedFile } from '../storage/storage.service';

const MAX_APPLICATION_IMAGE_SIZE = 5 * 1024 * 1024;
const APPLICATION_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

@ApiTags('Housing & Dormitories')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('housing')
export class HousingController {
  constructor(private readonly housingService: HousingService) {}

  @Public()
  @Get('properties')
  @ApiOperation({ summary: 'Search properties & dormitories' })
  async findAllProperties(
    @Query('type') type?: string,
    @Query('maxPrice') maxPrice?: number,
  ) {
    return this.housingService.findAllProperties({ type, maxPrice });
  }

  @Public()
  @Get('properties/:id')
  @ApiOperation({ summary: 'Get details for a property' })
  async findPropertyById(@Param('id') id: string) {
    return this.housingService.findPropertyById(id);
  }

  @Get('billing-properties')
  @Roles(Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'List properties available for invoice creation' })
  async findInvoiceProperties(@CurrentUser() user: User) {
    return this.housingService.findInvoiceProperties(user);
  }

  @Get('properties/:id/billing-tenants')
  @Roles(Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'List active tenants available for invoicing' })
  async findInvoiceTenants(
    @Param('id') propertyId: string,
    @CurrentUser() user: User,
  ) {
    return this.housingService.findInvoiceTenants(propertyId, user);
  }
  @Get('manager/properties')
  @Roles(Role.PROPERTY_MANAGER)
  @ApiOperation({ summary: 'List properties assigned to the current manager' })
  async getManagedProperties(@CurrentUser() user: User) {
    return this.housingService.findPropertiesAssignedToManager(user.id);
  }

  @Get('manager/tenants')
  @Roles(Role.PROPERTY_MANAGER)
  @ApiOperation({ summary: "List current tenants in the manager's properties" })
  async getManagedTenants(@CurrentUser() user: User) {
    return this.housingService.findTenantsAssignedToManager(user.id);
  }

  @Get('manager/applications')
  @Roles(Role.PROPERTY_MANAGER)
  @ApiOperation({ summary: "List applications for the manager's properties" })
  async getManagedApplications(@CurrentUser() user: User) {
    return this.housingService.findApplicationsForManager(user.id);
  }

  @Post('properties')
  @Roles(Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'Create a property/dormitory listing' })
  async createProperty(
    @Body() dto: CreatePropertyDto,
    @CurrentUser() user: User,
  ) {
    return this.housingService.createProperty(dto, user);
  }

  @Patch('properties/:id')
  @Roles(Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'Update a property/dormitory listing' })
  async updateProperty(
    @Param('id') id: string,
    @Body() dto: UpdatePropertyDto,
  ) {
    return this.housingService.updateProperty(id, dto);
  }

  @Post('applications')
  @Roles(Role.STUDENT)
  @ApiOperation({ summary: 'Submit an application for a dorm/boarding house' })
  async apply(
    @Body() dto: CreateApplicationDto,
    @CurrentUser() user: User,
  ) {
    return this.housingService.createApplication(dto, user);
  }

  @Get('applications/:id')
  @Roles(Role.STUDENT, Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'Get a housing application by ID' })
  async getApplicationById(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.housingService.findApplicationById(
      id,
      user.role === Role.STUDENT ? user.id : undefined,
    );
  }

  @Post('applications/:id/documents')
  @Roles(Role.STUDENT, Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'Upload supporting images for an application' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        files: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
        },
      },
    },
  })
  @UseInterceptors(
    FilesInterceptor('files', 5, {
      limits: {
        fileSize: MAX_APPLICATION_IMAGE_SIZE,
        files: 5,
      },
      fileFilter: (_request, file, callback) => {
        if (!APPLICATION_IMAGE_MIME_TYPES.has(file.mimetype)) {
          return callback(
            new BadRequestException('Only JPG, PNG, and WebP images are allowed.'),
            false,
          );
        }
        callback(null, true);
      },
    }),
  )
  async uploadApplicationDocuments(
    @Param('id') applicationId: string,
    @UploadedFiles() files: StorageUploadedFile[],
    @CurrentUser() user: User,
  ) {
    return this.housingService.uploadApplicationDocuments(
      applicationId,
      files,
      user,
    );
  }

  @Get('applications/:id/documents')
  @Roles(Role.STUDENT, Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'List supporting images for an application' })
  async getApplicationDocuments(
    @Param('id') applicationId: string,
    @CurrentUser() user: User,
  ) {
    return this.housingService.findApplicationDocuments(applicationId, user);
  }

  @Get('applications/:id/documents/:documentId/file')
  @Roles(Role.STUDENT, Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'Retrieve an application image file' })
  async getApplicationDocumentFile(
    @Param('id') applicationId: string,
    @Param('documentId') documentId: string,
    @CurrentUser() user: User,
    @Res() response: Response,
  ): Promise<void> {
    const file = await this.housingService.getApplicationDocumentFile(
      applicationId,
      documentId,
      user,
    );
    const safeFilename = file.filename.replace(/["\\\r\n]/g, '_');
    response.setHeader('Content-Type', file.mimeType);
    response.setHeader(
      'Content-Disposition',
      `inline; filename="${safeFilename}"`,
    );
    await pipeline(file.stream, response);
  }

  @Delete('applications/:id/documents/:documentId')
  @Roles(Role.STUDENT, Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'Delete a supporting image from an application' })
  async deleteApplicationDocument(
    @Param('id') applicationId: string,
    @Param('documentId') documentId: string,
    @CurrentUser() user: User,
  ) {
    await this.housingService.deleteApplicationDocument(
      applicationId,
      documentId,
      user,
    );
    return { message: 'Application image deleted successfully.' };
  }

  @Get('my-applications')
  @Roles(Role.STUDENT)
  @ApiOperation({ summary: 'Get current student applications' })
  async getMyApplications(@CurrentUser() user: User) {
    return this.housingService.findApplicationsByUser(user);
  }

  @Get('admin/application-report')
  @Roles(Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'Get filtered housing application report' })
  async getAdminApplicationReport(
    @Query() filters: AdminApplicationReportQueryDto,
    @CurrentUser() user: User,
  ) {
    return this.housingService.findAdminApplicationReport(filters, user);
  }

  @Patch('applications/:id/compliance')
  @Roles(Role.UNIVERSITY_ADMIN)
  @ApiOperation({
    summary: 'Flag or clear an application policy exception or escalation',
  })
  async updateApplicationCompliance(
    @Param('id') id: string,
    @Body() dto: UpdateApplicationComplianceDto,
  ) {
    return this.housingService.updateApplicationCompliance(id, dto);
  }

  @Get('my-residence')
  @Roles(Role.STUDENT)
  @ApiOperation({ summary: 'Get current assigned dormitory property and room for logged-in student' })
  async getMyResidence(@CurrentUser() user: User) {
    return this.housingService.getMyResidence(user);
  }

  @Get('applications/review')
  @Roles(Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({
    summary: 'List applications for manager review',
    description:
      'Returns applications newest first with applicant name/email, property name, optional unit room, status, remarks, and submission date. Property managers only see applications for their properties; university admins see all applications.',
  })
  async getApplicationsForReview(@CurrentUser() user: User) {
    return this.housingService.findApplicationsForReview(user);
  }

  @Patch('applications/:id/status')
  @Roles(Role.PROPERTY_MANAGER, Role.UNIVERSITY_ADMIN)
  @ApiOperation({ summary: 'Approve or reject an application' })
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateApplicationStatusDto,
    @CurrentUser() user: User,
  ) {
    return this.housingService.updateApplicationStatus(id, dto.status, user);
  }
}
