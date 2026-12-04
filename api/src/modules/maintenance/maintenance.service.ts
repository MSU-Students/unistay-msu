import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MaintenanceTicket, OutageReport, TicketActivity, TicketStatus } from './entities/ticket.entity';
import {
  CreateOutageReportDto,
  CreateTicketDto,
  UpdateMaintenanceTicketDto,
  UpdateTicketStatusDto,
} from './dto/maintenance.dto';
import { User } from '../users/entities/user.entity';
import { HousingService } from '../housing/housing.service';
import { Unit } from '../housing/entities/property.entity';
import { Role } from '../../common/enums/role.enum';

@Injectable()
export class MaintenanceService {
  constructor(
    @InjectRepository(MaintenanceTicket)
    private readonly ticketRepo: Repository<MaintenanceTicket>,
    @InjectRepository(OutageReport)
    private readonly outageRepo: Repository<OutageReport>,
    private readonly housingService: HousingService,
  ) {}

  async findAllTickets(
    reporterId?: string,
    propertyManagerId?: string,
  ): Promise<MaintenanceTicket[]> {
    const qb = this.ticketRepo.createQueryBuilder('ticket')
      .leftJoinAndSelect('ticket.reporter', 'reporter')
      .leftJoinAndSelect('ticket.property', 'property')
      .leftJoinAndSelect('ticket.unit', 'unit')
      .leftJoinAndSelect('ticket.activities', 'activities')
      .leftJoinAndSelect('activities.actor', 'activityActor')
      .orderBy('ticket.createdAt', 'DESC')
      .addOrderBy('activities.createdAt', 'ASC');

    if (reporterId) {
      qb.andWhere('reporter.id = :reporterId', { reporterId });
    }
    if (propertyManagerId) {
      qb.innerJoin('property.manager', 'propertyManager')
        .andWhere('propertyManager.id = :propertyManagerId', {
          propertyManagerId,
        });
    }

    return qb.getMany();
  }

  async findTicketById(
    id: string,
    reporterId?: string,
    propertyManagerId?: string,
  ): Promise<MaintenanceTicket> {
    const qb = this.ticketRepo
      .createQueryBuilder('ticket')
      .leftJoinAndSelect('ticket.reporter', 'reporter')
      .leftJoinAndSelect('ticket.property', 'property')
      .leftJoinAndSelect('ticket.unit', 'unit')
      .leftJoinAndSelect('ticket.activities', 'activities')
      .leftJoinAndSelect('activities.actor', 'activityActor')
      .where('ticket.id = :id', { id });

    if (reporterId) {
      qb.andWhere('reporter.id = :reporterId', { reporterId });
    }
    if (propertyManagerId) {
      qb.innerJoin('property.manager', 'propertyManager')
        .andWhere('propertyManager.id = :propertyManagerId', {
          propertyManagerId,
        });
    }

    const ticket = await qb
      .orderBy('activities.createdAt', 'ASC')
      .getOne();
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${id} not found`);
    }
    return ticket;
  }

  async createTicket(dto: CreateTicketDto, reporter: User): Promise<MaintenanceTicket> {
    let propertyId = dto.propertyId;
    let unit: Unit | undefined = undefined;

    // Retrieve resident's assigned residence
    const residence = await this.housingService.getMyResidence(reporter);
    if (residence) {
      propertyId = propertyId || residence.property.id;
      unit = residence.unit;
    }

    if (dto.unitId) {
      try {
        unit = await this.housingService.findUnitById(dto.unitId);
      } catch {
        // Fall back to residence.unit if provided unitId lookup fails
      }
    }

    const property = await this.housingService.findPropertyById(propertyId);

    const ticket = this.ticketRepo.create({
      title: dto.title,
      description: dto.description,
      category: dto.category,
      priority: dto.priority,
      photoUrls: dto.photoUrls || [],
      reporter,
      property,
      unit,
      status: TicketStatus.OPEN,
    });
    return this.ticketRepo.manager.transaction(async (manager) => {
      const savedTicket = await manager.save(ticket);
      await manager.save(TicketActivity, {
        ticket: savedTicket,
        actor: reporter,
        note: 'Ticket submitted',
        status: TicketStatus.OPEN,
      });
      return savedTicket;
    });
  }

  async updateTicketStatus(
    id: string,
    dto: UpdateTicketStatusDto,
    actor: User,
  ): Promise<MaintenanceTicket> {
    return this.updateTicket(id, dto, actor);
  }

  async updateTicket(
    id: string,
    dto: UpdateMaintenanceTicketDto,
    actor: User,
  ): Promise<MaintenanceTicket> {
    const ticket = await this.findTicketById(
      id,
      undefined,
      actor.role === Role.PROPERTY_MANAGER ? actor.id : undefined,
    );
    const changed = dto.status !== undefined
      || dto.assignedToName !== undefined
      || dto.note !== undefined
      || dto.resolutionNotes !== undefined;
    if (!changed) {
      throw new BadRequestException('At least one ticket field must be updated.');
    }

    if (dto.status !== undefined) {
      ticket.status = dto.status;
    }
    if (dto.assignedToName !== undefined) {
      ticket.assignedToName = dto.assignedToName.trim() || undefined;
    }
    if (dto.resolutionNotes !== undefined) {
      ticket.resolutionNotes = dto.resolutionNotes;
    }
    if (
      dto.status === TicketStatus.RESOLVED
      || dto.status === TicketStatus.CLOSED
    ) {
      ticket.resolvedAt = ticket.resolvedAt || new Date();
    }

    await this.ticketRepo.manager.transaction(async (manager) => {
      await manager.save(ticket);
      await manager.save(TicketActivity, {
        ticket,
        actor,
        status: ticket.status,
        assignedToName: ticket.assignedToName,
        note: dto.note,
        resolutionNotes: dto.resolutionNotes,
      });
    });
    return this.findTicketById(
      id,
      undefined,
      actor.role === Role.PROPERTY_MANAGER ? actor.id : undefined,
    );
  }

  // Outage status tracking
  async findActiveOutages(): Promise<OutageReport[]> {
    return this.outageRepo.find({
      where: { isActive: true },
      order: { createdAt: 'DESC' },
    });
  }

  async createOutage(dto: CreateOutageReportDto, reportedBy: User): Promise<OutageReport> {
    const outage = this.outageRepo.create({
      utilityType: dto.utilityType,
      affectedArea: dto.affectedArea,
      message: dto.message,
      estimatedRestoration: dto.estimatedRestoration ? new Date(dto.estimatedRestoration) : undefined,
      reportedBy,
      isActive: true,
    });
    return this.outageRepo.save(outage);
  }
}
