import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateDisputeDto } from './dto/create-dispute.dto';
import { UpdateDisputeDto } from './dto/update-dispute.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Dispute, DisputeStatus } from './entities/dispute.entity';
import { User } from '../users/entities/user.entity';
import { Role } from '../../common/enums/role.enum';

@Injectable()
export class DisputesService {
  constructor(
    @InjectRepository(Dispute)
    private readonly disputeRepo: Repository<Dispute>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async create(createDisputeDto: CreateDisputeDto, postedBy: User) {
    const dispute = this.disputeRepo.create({
      ...createDisputeDto,
      postedBy,
      status: DisputeStatus.OPEN,
      statusHistory: [
        {
          status: DisputeStatus.OPEN,
          changedAt: new Date().toISOString(),
          changedBy: postedBy.id,
          action: 'created',
        },
      ],
    });
    return this.disputeRepo.save(dispute);
  }

  findAll(currentUser: User) {
    if (currentUser.role === Role.STUDENT) {
      return this.disputeRepo.find({
        where: { postedBy: { id: currentUser.id } },
        order: { createdAt: 'DESC' },
      });
    }
    return this.disputeRepo.find({ order: { createdAt: 'DESC' } });
  }

  async findOne(id: string, currentUser: User) {
    const dispute = await this.disputeRepo.findOne({ where: { id } });
    if (!dispute) {
      throw new NotFoundException(`Dispute with ID ${id} not found`);
    }
    this.ensureStudentOwner(dispute, currentUser);
    return dispute;
  }

  async update(id: string, updateDisputeDto: UpdateDisputeDto, currentUser: User) {
    const dispute = await this.disputeRepo.findOne({ where: { id } });
    if (!dispute) {
      throw new NotFoundException(`Dispute with ID ${id} not found`);
    }
    this.ensureStudentOwner(dispute, currentUser);

    if (
      updateDisputeDto.status &&
      currentUser.role === Role.STUDENT
    ) {
      throw new ForbiddenException('Students cannot change dispute status');
    }

    if (
      updateDisputeDto.status &&
      updateDisputeDto.status !== dispute.status
    ) {
      dispute.status = updateDisputeDto.status;
      dispute.statusHistory = [
        ...(dispute.statusHistory || []),
        {
          status: dispute.status,
          changedAt: new Date().toISOString(),
          changedBy: currentUser.id,
          action: 'status_changed',
        },
      ];
    }

    const { status, ...editableFields } = updateDisputeDto;
    if (Object.keys(editableFields).length > 0) {
      Object.assign(dispute, editableFields);
      dispute.statusHistory = [
        ...(dispute.statusHistory || []),
        {
          status: dispute.status,
          changedAt: new Date().toISOString(),
          changedBy: currentUser.id,
          action: 'updated',
        },
      ];
    }
    return this.disputeRepo.save(dispute);
  }

  async updateStatus(id: string, status: DisputeStatus, changedBy: User) {
    if (!Object.values(DisputeStatus).includes(status)) {
      throw new BadRequestException('Invalid dispute status');
    }
    const dispute = await this.disputeRepo.findOne({ where: { id } });
    if (!dispute) {
      throw new NotFoundException(`Dispute with ID ${id} not found`);
    }
    if (dispute.status !== status) {
      dispute.status = status;
      dispute.statusHistory = [
        ...(dispute.statusHistory || []),
        {
          status,
          changedAt: new Date().toISOString(),
          changedBy: changedBy.id,
          action: 'status_changed',
        },
      ];
    }
    return this.disputeRepo.save(dispute);
  }

  async assign(id: string, assigneeId: string, assignedBy: User) {
    const dispute = await this.disputeRepo.findOne({ where: { id } });
    if (!dispute) {
      throw new NotFoundException(`Dispute with ID ${id} not found`);
    }
    const assignee = await this.userRepo.findOne({ where: { id: assigneeId } });
    if (!assignee) {
      throw new NotFoundException(`User with ID ${assigneeId} not found`);
    }
    if (!assignee.isActive) {
      throw new BadRequestException('Cannot assign a dispute to an inactive user');
    }
    if (
      assignee.role !== Role.PROPERTY_MANAGER &&
      assignee.role !== Role.UNIVERSITY_ADMIN
    ) {
      throw new BadRequestException('Disputes can only be assigned to staff users');
    }

    const changedAssignment = dispute.assignedTo?.id !== assignee.id;
    dispute.assignedTo = assignee;
    dispute.status = DisputeStatus.ASSIGNED;
    if (changedAssignment) {
      dispute.statusHistory = [
        ...(dispute.statusHistory || []),
        {
          status: DisputeStatus.ASSIGNED,
          changedAt: new Date().toISOString(),
          changedBy: assignedBy.id,
          action: 'assigned',
          assignedTo: assignee.id,
        },
      ];
    }
    return this.disputeRepo.save(dispute);
  }

  async remove(id: string) {
    const dispute = await this.disputeRepo.findOne({ where: { id } });
    if (!dispute) {
      throw new NotFoundException(`Dispute with ID ${id} not found`);
    }
    await this.disputeRepo.remove(dispute);
    return dispute;
  }

  private ensureStudentOwner(dispute: Dispute, currentUser: User) {
    if (
      currentUser.role === Role.STUDENT &&
      dispute.postedBy?.id !== currentUser.id
    ) {
      throw new ForbiddenException('Students can only access their own disputes');
    }
  }
}
