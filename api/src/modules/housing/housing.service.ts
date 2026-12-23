import {
  BadRequestException,
  ForbiddenException,
  InternalServerErrorException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Property,
  PropertyType,
  Unit,
} from './entities/property.entity';
import {
  Application,
  ApplicationStatus,
  Lease,
} from './entities/application.entity';
import {
  AdminApplicationReportQueryDto,
  CreateApplicationDto,
  CreatePropertyDto,
  UpdateApplicationComplianceDto,
  UpdatePropertyDto,
} from './dto/housing.dto';
import { User } from '../users/entities/user.entity';
import { Role } from '../../common/enums/role.enum';
import { ApplicationDocument } from './entities/application-document.entity';
import { StorageService, StorageUploadedFile } from '../storage/storage.service';
import * as crypto from 'crypto';

const MAX_APPLICATION_DOCUMENTS = 5;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

/**
 * Service managing housing properties, dormitory units, applications, and resident assignments.
 */
@Injectable()
export class HousingService implements OnModuleInit {
  private readonly logger = new Logger(HousingService.name);

  constructor(
    @InjectRepository(Property)
    private readonly propertyRepo: Repository<Property>,
    @InjectRepository(Unit)
    private readonly unitRepo: Repository<Unit>,
    @InjectRepository(Application)
    private readonly applicationRepo: Repository<Application>,
    @InjectRepository(Lease)
    private readonly leaseRepo: Repository<Lease>,
    @InjectRepository(ApplicationDocument)
    private readonly applicationDocumentRepo: Repository<ApplicationDocument>,
    private readonly storageService: StorageService,
  ) {}

  async uploadApplicationDocuments(
    applicationId: string,
    files: StorageUploadedFile[],
    user: User,
  ) {
    await this.getApplicationDocumentAccess(applicationId, user);
    if (!files?.length) {
      throw new BadRequestException('At least one image file is required.');
    }
    if (files.length > MAX_APPLICATION_DOCUMENTS) {
      throw new BadRequestException(
        `An application can have at most ${MAX_APPLICATION_DOCUMENTS} images.`,
      );
    }

    files.forEach((file) => this.validateApplicationImage(file));

    const uploadedReferences: string[] = [];
    try {
      const saved = await this.applicationRepo.manager.transaction(
        async (entityManager) => {
          const lockedApplication = await entityManager.findOne(Application, {
            where: { id: applicationId },
            lock: { mode: 'pessimistic_write' },
          });
          if (!lockedApplication) {
            throw new NotFoundException(
              `Application with ID ${applicationId} not found`,
            );
          }

          const documentRepo =
            entityManager.getRepository(ApplicationDocument);
          const currentCount = await documentRepo.count({
            where: { application: { id: applicationId } },
          });
          if (currentCount + files.length > MAX_APPLICATION_DOCUMENTS) {
            throw new BadRequestException(
              `An application can have at most ${MAX_APPLICATION_DOCUMENTS} images.`,
            );
          }

          const documents = [];
          for (const file of files) {
            const objectName = `housing-applications/${applicationId}/${crypto.randomUUID()}${IMAGE_EXTENSIONS[file.mimetype]}`;
            const fileReference = await this.storageService.uploadPrivateFile(
              file,
              objectName,
            );
            uploadedReferences.push(fileReference);
            documents.push(
              documentRepo.create({
                application: { id: applicationId },
                filename: file.originalname,
                mimeType: file.mimetype,
                fileSize: file.size,
                fileReference,
              }),
            );
          }
          return documentRepo.save(documents);
        },
      );
      return saved.map((document) =>
        this.toApplicationDocumentResponse(document),
      );
    } catch (error) {
      for (const fileReference of uploadedReferences) {
        try {
          await this.storageService.deletePrivateFile(fileReference);
        } catch (cleanupError) {
          this.logger.error(
            `Failed to clean up uploaded application document ${fileReference}: ${(cleanupError as Error)?.message || cleanupError}`,
          );
        }
      }
      if (error instanceof Error) {
        throw error;
      }
      throw new InternalServerErrorException('Unable to save uploaded images.');
    }
  }

  async findApplicationDocuments(applicationId: string, user: User) {
    await this.getApplicationDocumentAccess(applicationId, user);
    const documents = await this.applicationDocumentRepo.find({
      where: { application: { id: applicationId } },
      order: { uploadedAt: 'ASC' },
    });
    return documents.map((document) =>
      this.toApplicationDocumentResponse(document),
    );
  }

  async getApplicationDocumentFile(
    applicationId: string,
    documentId: string,
    user: User,
  ) {
    await this.getApplicationDocumentAccess(applicationId, user);
    const document = await this.applicationDocumentRepo.findOne({
      where: {
        id: documentId,
        application: { id: applicationId },
      },
    });
    if (!document) {
      throw new NotFoundException(
        `Document with ID ${documentId} not found for this application`,
      );
    }

    return {
      stream: await this.storageService.getPrivateFile(document.fileReference),
      mimeType: document.mimeType,
      filename: document.filename,
    };
  }

  async deleteApplicationDocument(
    applicationId: string,
    documentId: string,
    user: User,
  ): Promise<void> {
    await this.getApplicationDocumentAccess(applicationId, user);
    const document = await this.applicationDocumentRepo.findOne({
      where: {
        id: documentId,
        application: { id: applicationId },
      },
    });
    if (!document) {
      throw new NotFoundException(
        `Document with ID ${documentId} not found for this application`,
      );
    }

    await this.storageService.deletePrivateFile(document.fileReference);
    await this.applicationDocumentRepo.remove(document);
  }

  private async getApplicationDocumentAccess(
    applicationId: string,
    user: User,
  ): Promise<Application> {
    const application = await this.applicationRepo.findOne({
      where: { id: applicationId },
      relations: ['applicant', 'property', 'property.manager'],
    });
    if (!application) {
      throw new NotFoundException(
        `Application with ID ${applicationId} not found`,
      );
    }

    const isApplicant = application.applicant?.id === user.id;
    const isAdmin = user.role === Role.UNIVERSITY_ADMIN;
    const isAssignedManager =
      user.role === Role.PROPERTY_MANAGER &&
      application.property?.manager?.id === user.id;
    if (!isApplicant && !isAdmin && !isAssignedManager) {
      throw new ForbiddenException(
        'You do not have permission to access documents for this application.',
      );
    }

    return application;
  }

  private validateApplicationImage(file: StorageUploadedFile): void {
    if (!IMAGE_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(
        'Only JPG, PNG, and WebP images are allowed.',
      );
    }
    if (file.size > MAX_IMAGE_SIZE || file.buffer.length > MAX_IMAGE_SIZE) {
      throw new BadRequestException('Each image must be 5 MB or smaller.');
    }

    const buffer = file.buffer;
    const isJpeg =
      file.mimetype === 'image/jpeg' &&
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;
    const isPng =
      file.mimetype === 'image/png' &&
      buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      );
    const isWebp =
      file.mimetype === 'image/webp' &&
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP';

    if (!isJpeg && !isPng && !isWebp) {
      throw new BadRequestException(
        'The uploaded file content does not match a supported image format.',
      );
    }
  }

  private toApplicationDocumentResponse(document: ApplicationDocument) {
    return {
      id: document.id,
      applicationId: document.application?.id,
      filename: document.filename,
      mimeType: document.mimeType,
      fileSize: document.fileSize,
      fileReference: `/api/v1/housing/applications/${document.application?.id}/documents/${document.id}/file`,
      uploadedAt: document.uploadedAt,
    };
  }

  async findInvoiceProperties(manager: User): Promise<Property[]> {
    const query = this.propertyRepo
      .createQueryBuilder('property')
      .leftJoinAndSelect('property.units', 'units')
      .leftJoinAndSelect('property.manager', 'manager');

    if (manager.role !== Role.UNIVERSITY_ADMIN) {
      query.where('manager.id = :managerId', { managerId: manager.id });
    }

    return query.getMany();
  }

  async findInvoiceTenants(
    propertyId: string,
    manager: User,
  ): Promise<
    {
      tenant: { id: string; fullName: string };
      units: { id: string; roomNumber: string; monthlyRate: number }[];
    }[]
  > {
    await this.findInvoiceProperty(propertyId, manager);
    const leases = await this.findActiveInvoiceLeases(propertyId);
    const tenants = new Map<
      string,
      {
        tenant: { id: string; fullName: string };
        units: { id: string; roomNumber: string; monthlyRate: number }[];
      }
    >();

    for (const lease of leases) {
      const option = tenants.get(lease.tenant.id) ?? {
        tenant: {
          id: lease.tenant.id,
          fullName: lease.tenant.fullName,
        },
        units: [],
      };
      if (!option.units.some((unit) => unit.id === lease.unit.id)) {
        option.units.push({
          id: lease.unit.id,
          roomNumber: lease.unit.roomNumber,
          monthlyRate: Number(lease.monthlyRate),
        });
      }
      tenants.set(lease.tenant.id, option);
    }

    return [...tenants.values()];
  }

  async findInvoiceParties(
    propertyId: string,
    tenantId: string,
    unitId: string | undefined,
    manager: User,
  ): Promise<{ tenant: User; property: Property; unit?: Unit }> {
    const property = await this.findInvoiceProperty(propertyId, manager);
    const matchingLease = (await this.findActiveInvoiceLeases(propertyId)).find(
      (lease) =>
        lease.tenant.id === tenantId &&
        (!unitId || lease.unit.id === unitId),
    );

    if (!matchingLease) {
      throw new BadRequestException(
        'The selected tenant and unit must belong to an active lease at this property.',
      );
    }

    return {
      tenant: matchingLease.tenant,
      property,
      unit: unitId ? matchingLease.unit : undefined,
    };
  }

  private async findInvoiceProperty(
    propertyId: string,
    manager: User,
  ): Promise<Property> {
    const property = await this.findPropertyById(propertyId);
    if (
      manager.role !== Role.UNIVERSITY_ADMIN &&
      property.manager?.id !== manager.id
    ) {
      throw new ForbiddenException(
        'You are not authorized to create invoices for this property.',
      );
    }
    return property;
  }

  private findActiveInvoiceLeases(propertyId: string): Promise<Lease[]> {
    return this.leaseRepo
      .createQueryBuilder('lease')
      .innerJoinAndSelect('lease.tenant', 'tenant')
      .innerJoinAndSelect('lease.unit', 'unit')
      .innerJoin('unit.property', 'property')
      .where('lease.isActive = :isActive', { isActive: true })
      .andWhere('tenant.role = :tenantRole', { tenantRole: Role.STUDENT })
      .andWhere('tenant.isActive = :tenantActive', { tenantActive: true })
      .andWhere('property.id = :propertyId', { propertyId })
      .getMany();
  }
  async onModuleInit() {
    await this.seedInitialHousing();
  }

  /**
   * Automatically seed initial MSU dormitories and units if none exist.
   */
  private async seedInitialHousing() {
    try {
      const count = await this.propertyRepo.count();
      if (count > 0) return;

      this.logger.log('Seeding initial housing properties and dormitory units...');

      // 1. Alumni Residence Hall (Institutional Dormitory)
      const alumniDorm = this.propertyRepo.create({
        name: 'Alumni Residence Hall',
        type: PropertyType.INSTITUTIONAL_DORM,
        description: 'Flagship institutional student dormitory inside Mindanao State University campus with high-speed campus fiber Wi-Fi.',
        address: 'Sector 2, MSU Main Campus, Marawi City',
        proximityToCollege: '5 mins walk to CNSM, 8 mins walk to CAS',
        amenities: ['Wi-Fi', 'Study Hall', '24/7 Campus Security', 'Common Kitchen', 'Water Refilling Station'],
        minMonthlyRate: 800,
        maxMonthlyRate: 1200,
        isAccredited: true,
      });

      const savedAlumni = await this.propertyRepo.save(alumniDorm);

      // Units for Alumni Dorm
      const alumniUnits = [
        this.unitRepo.create({ roomNumber: 'Room 101', capacity: 4, occupiedCount: 3, monthlyRent: 800, isAvailable: true, property: savedAlumni }),
        this.unitRepo.create({ roomNumber: 'Room 102', capacity: 4, occupiedCount: 4, monthlyRent: 800, isAvailable: false, property: savedAlumni }),
        this.unitRepo.create({ roomNumber: 'Room 204', capacity: 2, occupiedCount: 1, monthlyRent: 1200, isAvailable: true, property: savedAlumni }),
        this.unitRepo.create({ roomNumber: 'Room 205', capacity: 2, occupiedCount: 2, monthlyRent: 1200, isAvailable: false, property: savedAlumni }),
      ];

      await this.unitRepo.save(alumniUnits);

      // 2. Marawi Heights Boarding House (Accredited Private Boarding House)
      const marawiHeights = this.propertyRepo.create({
        name: 'Marawi Heights Boarding House',
        type: PropertyType.PRIVATE_BOARDING_HOUSE,
        description: 'Accredited off-campus private student housing with individual sub-metered electricity and study desks.',
        address: 'Commercial Center, 4th Street, MSU Marawi',
        proximityToCollege: '3 mins walk to CBAA, 5 mins walk to College of Law',
        amenities: ['Individual Sub-meter', 'CCTV Security', 'Gated Compound', 'Backup Generator'],
        minMonthlyRate: 1500,
        maxMonthlyRate: 2500,
        isAccredited: true,
      });

      const savedHeights = await this.propertyRepo.save(marawiHeights);

      const heightsUnits = [
        this.unitRepo.create({ roomNumber: 'Unit A1', capacity: 2, occupiedCount: 1, monthlyRent: 1800, isAvailable: true, property: savedHeights }),
        this.unitRepo.create({ roomNumber: 'Unit A2', capacity: 2, occupiedCount: 2, monthlyRent: 1800, isAvailable: false, property: savedHeights }),
        this.unitRepo.create({ roomNumber: 'Unit B1', capacity: 1, occupiedCount: 0, monthlyRent: 2500, isAvailable: true, property: savedHeights }),
      ];

      await this.unitRepo.save(heightsUnits);

      this.logger.log('Initial housing properties and units seeded successfully.');
    } catch (err: any) {
      this.logger.warn(`Initial housing seed deferred: ${err?.message || err}`);
    }
  }

  async findAllProperties(
    query?: { type?: string; maxPrice?: number },
  ): Promise<Property[]> {
    const qb = this.propertyRepo
      .createQueryBuilder('property')
      .leftJoinAndSelect('property.units', 'units')
      .leftJoinAndSelect('property.manager', 'manager');

    if (query?.type) {
      qb.andWhere('property.type = :type', { type: query.type });
    }

    if (query?.maxPrice) {
      qb.andWhere('property.minMonthlyRate <= :maxPrice', {
        maxPrice: query.maxPrice,
      });
    }

    return qb.getMany();
  }

  async findPropertyById(id: string): Promise<Property> {
    const property = await this.propertyRepo.findOne({
      where: { id },
      relations: ['units', 'manager'],
    });

    if (!property) {
      throw new NotFoundException(`Property with ID ${id} not found`);
    }

    return property;
  }

  async findUnitById(id: string): Promise<Unit> {
    const unit = await this.unitRepo.findOne({
      where: { id },
      relations: ['property'],
    });
    if (!unit) {
      throw new NotFoundException(`Unit with ID ${id} not found`);
    }
    return unit;
  }

  
  async findApplicationById(
    id: string,
    applicantId?: string,
  ): Promise<Application> {
    const application = await this.applicationRepo.findOne({
      where: { id },
      relations: ['applicant', 'property', 'unit'],
    });

    if (!application) {
      throw new NotFoundException(`Application with ID ${id} not found`);
    }

    if (applicantId && application.applicant.id !== applicantId) {
      throw new ForbiddenException(
        'Students can only access their own housing applications',
      );
    }

    return application;
  }

 
  async findPropertiesAssignedToManager(managerId: string): Promise<Property[]> {
    return this.propertyRepo.find({
      where: { manager: { id: managerId } },
      relations: ['units'],
      order: { name: 'ASC' },
    });
  }

  async findTenantsAssignedToManager(managerId: string): Promise<User[]> {
    const leases = await this.leaseRepo
      .createQueryBuilder('lease')
      .innerJoinAndSelect('lease.tenant', 'tenant')
      .innerJoin('lease.unit', 'unit')
      .innerJoin('unit.property', 'property')
      .where('lease.isActive = :isActive', { isActive: true })
      .andWhere('property.managerId = :managerId', { managerId })
      .orderBy('tenant.fullName', 'ASC')
      .getMany();

    return Array.from(
      new Map(leases.map(({ tenant }) => [tenant.id, tenant])).values(),
    );
  }

  async isTenantAssignedToManager(
    tenantId: string,
    managerId: string,
  ): Promise<boolean> {
    const count = await this.leaseRepo
      .createQueryBuilder('lease')
      .innerJoin('lease.tenant', 'tenant')
      .innerJoin('lease.unit', 'unit')
      .innerJoin('unit.property', 'property')
      .where('lease.isActive = :isActive', { isActive: true })
      .andWhere('tenant.id = :tenantId', { tenantId })
      .andWhere('property.managerId = :managerId', { managerId })
      .getCount();

    return count > 0;
  }

  async isTenantAssignedToProperty(
    tenantId: string,
    propertyId: string,
  ): Promise<boolean> {
    const count = await this.leaseRepo
      .createQueryBuilder('lease')
      .innerJoin('lease.tenant', 'tenant')
      .innerJoin('lease.unit', 'unit')
      .innerJoin('unit.property', 'property')
      .where('lease.isActive = :isActive', { isActive: true })
      .andWhere('tenant.id = :tenantId', { tenantId })
      .andWhere('property.id = :propertyId', { propertyId })
      .getCount();

    return count > 0;
  }

  async findApplicationsForManager(managerId: string): Promise<Application[]> {
    return this.applicationRepo
      .createQueryBuilder('application')
      .innerJoinAndSelect('application.property', 'property')
      .leftJoinAndSelect('application.unit', 'unit')
      .leftJoinAndSelect('application.applicant', 'applicant')
      .where('property.managerId = :managerId', { managerId })
      .orderBy('application.createdAt', 'DESC')
      .getMany();
  }

  async assertPropertyAssignedToManager(
    propertyId: string,
    managerId: string,
  ): Promise<void> {
    const property = await this.propertyRepo.findOne({
      where: { id: propertyId, manager: { id: managerId } },
      select: { id: true },
    });

    if (!property) {
      throw new ForbiddenException(
        'You can only access your assigned properties',
      );
    }
  }

  async createProperty(
    dto: CreatePropertyDto,
    manager: User,
  ): Promise<Property> {
    const property = this.propertyRepo.create({
      ...dto,
      manager,
    });

    return this.propertyRepo.save(property);
  }

  async updateProperty(
    id: string,
    dto: UpdatePropertyDto,
  ): Promise<Property> {
    const property = await this.findPropertyById(id);

    Object.assign(property, dto);

    return this.propertyRepo.save(property);
  }

  async createApplication(
    dto: CreateApplicationDto,
    applicant: User,
  ): Promise<Application> {
    const property = await this.findPropertyById(dto.propertyId);

    let unit: Unit | undefined = undefined;
    if (dto.unitId) {
      unit = await this.findUnitById(dto.unitId);
    }
    const application = this.applicationRepo.create({
      applicant,
      property,
      unit,
      remarks: dto.remarks,
      status: ApplicationStatus.PENDING,
      statusHistory: [
        {
          status: ApplicationStatus.PENDING,
          changedAt: new Date().toISOString(),
          changedBy: applicant.id,
        },
      ],
    });

    return this.applicationRepo.save(application);
  }

  async findApplicationsByUser(user: User): Promise<Application[]> {
    return this.applicationRepo.find({
      where: { applicant: { id: user.id } },
      relations: ['property', 'unit'],
      order: { createdAt: 'DESC' },
    });
  }

  async findApplicationsForReview(user: User): Promise<Application[]> {
    const query = this.applicationRepo
      .createQueryBuilder('application')
      .leftJoin('application.applicant', 'applicant')
      .leftJoin('application.property', 'property')
      .leftJoin('application.unit', 'unit')
      .leftJoin('property.manager', 'manager')
      .select([
        'application.id',
        'application.status',
        'application.remarks',
        'application.createdAt',
        'applicant.id',
        'applicant.fullName',
        'applicant.email',
        'property.id',
        'property.name',
        'unit.id',
        'unit.roomNumber',
      ])
      .orderBy('application.createdAt', 'DESC');

    if (user.role === Role.PROPERTY_MANAGER) {
      query.andWhere('manager.id = :managerId', { managerId: user.id });
    }

    return query.getMany();
  }

  async updateApplicationStatus(
    id: string,
    status: ApplicationStatus,
    changedBy: User,
  ): Promise<Application> {
    const application = await this.applicationRepo.findOne({
      where: { id },
      relations: ['property', 'property.manager'],
    });

    if (!application) {
      throw new NotFoundException(`Application with ID ${id} not found`);
    }

    if (
      changedBy.role === Role.PROPERTY_MANAGER &&
      application.property.manager?.id !== changedBy.id
    ) {
      throw new ForbiddenException(
        'You can only update applications for your assigned properties',
      );
    }

    if (application.status !== status) {
      application.status = status;
      application.statusHistory = [
        ...(application.statusHistory || []),
        {
          status,
          changedAt: new Date().toISOString(),
          changedBy: changedBy.id,
        },
      ];
    }

    return this.applicationRepo.save(application);
  }

  async findAdminApplicationReport(
    filters: AdminApplicationReportQueryDto,
    user: User,
  ) {
    if (
      filters.fromDate &&
      filters.toDate &&
      filters.fromDate > filters.toDate
    ) {
      throw new BadRequestException(
        'fromDate must be on or before toDate',
      );
    }

    const query = this.applicationRepo
      .createQueryBuilder('application')
      .leftJoinAndSelect('application.applicant', 'applicant')
      .leftJoinAndSelect('application.property', 'property')
      .leftJoin('property.manager', 'manager')
      .leftJoinAndSelect('application.unit', 'unit')
      .orderBy('application.createdAt', 'DESC');

    if (user.role === Role.PROPERTY_MANAGER) {
      query.andWhere('manager.id = :managerId', {
        managerId: user.id,
      });
    } else if (user.role !== Role.UNIVERSITY_ADMIN) {
      throw new ForbiddenException(
        'You cannot access housing application reports',
      );
    }

    if (filters.propertyId) {
      query.andWhere('property.id = :propertyId', {
        propertyId: filters.propertyId,
      });
    }

    if (filters.status) {
      query.andWhere('application.status = :status', {
        status: filters.status,
      });
    }

    if (filters.fromDate) {
      query.andWhere('application.createdAt >= :fromDate', {
        fromDate: new Date(`${filters.fromDate}T00:00:00.000Z`),
      });
    }

    if (filters.toDate) {
      const dayAfterToDate = new Date(
        `${filters.toDate}T00:00:00.000Z`,
      );

      dayAfterToDate.setUTCDate(dayAfterToDate.getUTCDate() + 1);

      query.andWhere('application.createdAt < :dayAfterToDate', {
        dayAfterToDate,
      });
    }

    const applications = await query.getMany();

    const count = (status: ApplicationStatus) =>
      applications.filter(
        (application) => application.status === status,
      ).length;

    return {
      summary: {
        total: applications.length,
        pending: count(ApplicationStatus.PENDING),
        approved: count(ApplicationStatus.APPROVED),
        rejected: count(ApplicationStatus.REJECTED),
        cancelled: count(ApplicationStatus.CANCELLED),
        policyExceptions: applications.filter(
          (application) => application.policyException,
        ).length,
        escalated: applications.filter(
          (application) => application.escalated,
        ).length,
      },
      applications: applications.map((application) => ({
        id: application.id,
        status: application.status,
        statusHistory: application.statusHistory || [],
        policyException: application.policyException,
        policyExceptionReason: application.policyExceptionReason,
        escalated: application.escalated,
        escalationReason: application.escalationReason,
        createdAt: application.createdAt,
        updatedAt: application.updatedAt,
        applicant: {
          id: application.applicant.id,
          fullName: application.applicant.fullName,
          studentIdNumber: application.applicant.studentIdNumber,
          college: application.applicant.college,
          course: application.applicant.course,
        },
        property: {
          id: application.property.id,
          name: application.property.name,
          address: application.property.address,
        },
        unit: application.unit
          ? {
              id: application.unit.id,
              roomNumber: application.unit.roomNumber,
            }
          : null,
      })),
    };
  }

  async updateApplicationCompliance(
    id: string,
    dto: UpdateApplicationComplianceDto,
  ): Promise<Application> {
    const application = await this.applicationRepo.findOne({
      where: { id },
    });
    if (!application) {
      throw new NotFoundException(`Application with ID ${id} not found`);
    }

    if (dto.policyException !== undefined) {
      application.policyException = dto.policyException;
      application.policyExceptionReason = dto.policyException
        ? dto.policyExceptionReason?.trim() ||
          application.policyExceptionReason
        : null;

      if (
        dto.policyException &&
        !application.policyExceptionReason
      ) {
        throw new BadRequestException(
          'A reason is required when flagging a policy exception',
        );
      }
    } else if (dto.policyExceptionReason !== undefined) {
      const reason = dto.policyExceptionReason.trim();

      if (application.policyException && !reason) {
        throw new BadRequestException(
          'A reason is required when a policy exception is flagged',
        );
      }

      application.policyExceptionReason = reason || null;
    }

    if (dto.escalated !== undefined) {
      application.escalated = dto.escalated;
      application.escalationReason = dto.escalated
        ? dto.escalationReason?.trim() ||
          application.escalationReason
        : null;

      if (dto.escalated && !application.escalationReason) {
        throw new BadRequestException(
          'A reason is required when escalating an application',
        );
      }
    } else if (dto.escalationReason !== undefined) {
      const reason = dto.escalationReason.trim();

      if (application.escalated && !reason) {
        throw new BadRequestException(
          'A reason is required when an application is escalated',
        );
      }

      application.escalationReason = reason || null;
    }

    return this.applicationRepo.save(application);
  }

  /**
   * Resolve active residence (assigned property and room) for a student.
   * Checks active leases first, then approved applications, or assigns to default demo room if first login.
   */
  async getMyResidence(user: User): Promise<{
    property: Property;
    unit: Unit;
    commonAreas: { id: string; name: string }[];
  } | null> {
    // 1. Check active lease
    const activeLease = await this.leaseRepo.findOne({
      where: { tenant: { id: user.id }, isActive: true },
      relations: ['unit', 'unit.property'],
    });

    if (activeLease && activeLease.unit && activeLease.unit.property) {
      return {
        property: activeLease.unit.property,
        unit: activeLease.unit,
        commonAreas: this.getCommonAreasForProperty(activeLease.unit.property),
      };
    }

    // 2. Check approved or existing application
    const app = await this.applicationRepo.findOne({
      where: { applicant: { id: user.id } },
      relations: ['property', 'unit', 'property.units'],
      order: { createdAt: 'DESC' },
    });

    if (app && app.property) {
      const assignedUnit =
        app.unit || (app.property.units && app.property.units[0]);

      if (assignedUnit) {
        return {
          property: app.property,
          unit: assignedUnit,
          commonAreas: this.getCommonAreasForProperty(app.property),
        };
      }
    }

    // 3. Fallback: Bind to first seeded institutional dorm & room for seamless testing
    const defaultProperties = await this.propertyRepo.find({
      relations: ['units'],
      order: { createdAt: 'ASC' },
      take: 1,
    });

    const defaultProperty = defaultProperties[0] ?? null;

    if (
      defaultProperty &&
      defaultProperty.units &&
      defaultProperty.units.length > 0
    ) {
      // Pick room 204 or first unit
      const defaultUnit =
        defaultProperty.units.find((u) => u.roomNumber.includes('204')) ||
        defaultProperty.units[0];

      return {
        property: defaultProperty,
        unit: defaultUnit,
        commonAreas: this.getCommonAreasForProperty(defaultProperty),
      };
    }

    return null;
  }

  private getCommonAreasForProperty(
    _property: Property,
  ): { id: string; name: string }[] {
    return [
      { id: 'common-cr', name: 'Shared Restroom / CR' },
      { id: 'common-hallway', name: 'Hallway / Corridor' },
      { id: 'common-kitchen', name: 'Shared Kitchen / Pantry' },
      { id: 'common-study', name: 'Study Hall' },
      { id: 'common-laundry', name: 'Laundry Area' },
    ];
  }
}