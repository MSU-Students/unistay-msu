import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Gig, GigApplication, GigStatus } from './entities/gig.entity';
import {
  ApplyForGigDto,
  CreateGigDto,
  CreateGigFlagDto,
  GigFlagQueueQueryDto,
  ReviewGigFlagDto,
  UpdateGigStatusDto,
} from './dto/gigs.dto';
import { User } from '../users/entities/user.entity';
import {
  GigFlag,
  GigFlagAdminAction,
  GigFlagReason,
  GigFlagStatus,
} from './entities/gig-flag.entity';
import { GigFlagAdminAudit } from './entities/gig-flag-admin-audit.entity';

const ACTIVE_FLAG_STATUSES = [
  GigFlagStatus.PENDING_REVIEW,
  GigFlagStatus.UNDER_REVIEW,
];

@Injectable()
export class GigsService {
  constructor(
    @InjectRepository(Gig)
    private readonly gigRepo: Repository<Gig>,
    @InjectRepository(GigApplication)
    private readonly appRepo: Repository<GigApplication>,
    @InjectRepository(GigFlag)
    private readonly flagRepo: Repository<GigFlag>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async findAllGigs(category?: string): Promise<Gig[]> {
    const qb = this.gigRepo.createQueryBuilder('gig')
      .leftJoinAndSelect('gig.postedBy', 'postedBy')
      .leftJoinAndSelect('gig.assignedTo', 'assignedTo')
      .leftJoinAndSelect('gig.applications', 'applications')
      .where('gig.isHidden = false')
      .orderBy('gig.createdAt', 'DESC');

    if (category) {
      qb.andWhere('gig.category = :category', { category });
    }

    return qb.getMany();
  }

  async findGigById(id: string): Promise<Gig> {
    const gig = await this.gigRepo.findOne({
      where: { id, isHidden: false },
      relations: ['postedBy', 'assignedTo', 'applications', 'applications.applicant'],
    });
    if (!gig) {
      throw new NotFoundException(`Gig with ID ${id} not found`);
    }
    return gig;
  }

  async createGig(dto: CreateGigDto, user: User): Promise<Gig> {
    const gig = this.gigRepo.create({
      ...dto,
      postedBy: user,
      status: GigStatus.OPEN,
    });
    return this.gigRepo.save(gig);
  }

  async applyForGig(gigId: string, dto: ApplyForGigDto, user: User): Promise<GigApplication> {
    const gig = await this.findGigById(gigId);
    if (gig.postedBy.id === user.id) {
      throw new BadRequestException('You cannot apply for your own posted gig.');
    }
    if (gig.status !== GigStatus.OPEN) {
      throw new BadRequestException('This gig is no longer accepting applications.');
    }

    const application = this.appRepo.create({
      gig,
      applicant: user,
      pitch: dto.pitch,
      status: 'pending',
    });
    return this.appRepo.save(application);
  }

  async assignGig(gigId: string, applicantId: string, poster: User): Promise<Gig> {
    const gig = await this.findGigById(gigId);
    if (gig.postedBy.id !== poster.id) {
      throw new BadRequestException('Only the gig creator can assign workers.');
    }

    const application = await this.appRepo.findOne({
      where: { gig: { id: gigId }, applicant: { id: applicantId } },
      relations: ['applicant'],
    });
    if (!application) {
      throw new NotFoundException('Selected applicant not found');
    }

    application.status = 'accepted';
    await this.appRepo.save(application);

    gig.assignedTo = application.applicant;
    gig.status = GigStatus.ASSIGNED;
    return this.gigRepo.save(gig);
  }

  async updateGigStatus(id: string, dto: UpdateGigStatusDto): Promise<Gig> {
    const gig = await this.findGigById(id);
    gig.status = dto.status;
    return this.gigRepo.save(gig);
  }

  async createFlag(
    gigId: string,
    dto: CreateGigFlagDto,
    user: User,
  ): Promise<{ flag: GigFlag; alreadyFlagged: boolean }> {
    if (!Object.values(GigFlagReason).includes(dto.reasonCategory)) {
      throw new BadRequestException('Select a valid flag reason.');
    }

    const details = dto.details?.trim();
    if (dto.reasonCategory === GigFlagReason.OTHER && !details) {
      throw new BadRequestException('Please provide details when selecting Other.');
    }

    const gig = await this.findGigById(gigId);
    if (gig.isHidden) {
      throw new NotFoundException(`Gig with ID ${gigId} not found`);
    }

    const existing = await this.flagRepo.findOne({
      where: {
        gig: { id: gigId },
        flaggedBy: { id: user.id },
        status: In(ACTIVE_FLAG_STATUSES),
      },
      relations: ['gig', 'flaggedBy'],
    });
    if (existing) {
      return { flag: existing, alreadyFlagged: true };
    }

    const flag = this.flagRepo.create({
      gig,
      flaggedBy: user,
      reasonCategory: dto.reasonCategory,
      details: details || undefined,
      status: GigFlagStatus.PENDING_REVIEW,
    });

    try {
      return {
        flag: await this.flagRepo.save(flag),
        alreadyFlagged: false,
      };
    } catch (error) {
      if ((error as { driverError?: { code?: string } })?.driverError?.code !== '23505') {
        throw error;
      }

      const concurrentFlag = await this.flagRepo.findOne({
        where: {
          gig: { id: gigId },
          flaggedBy: { id: user.id },
          status: In(ACTIVE_FLAG_STATUSES),
        },
        relations: ['gig', 'flaggedBy'],
      });
      if (!concurrentFlag) {
        throw error;
      }
      return { flag: concurrentFlag, alreadyFlagged: true };
    }
  }

  async getFlagQueue(query: GigFlagQueueQueryDto): Promise<GigFlag[]> {
    const qb = this.flagRepo
      .createQueryBuilder('flag')
      .leftJoinAndSelect('flag.gig', 'gig')
      .leftJoinAndSelect('flag.flaggedBy', 'flaggedBy')
      .orderBy('flag.createdAt', 'DESC');

    if (query.status) {
      qb.andWhere('flag.status = :status', { status: query.status });
    } else {
      qb.andWhere('flag.status IN (:...activeStatuses)', {
        activeStatuses: ACTIVE_FLAG_STATUSES,
      });
    }
    if (query.reason) {
      qb.andWhere('flag.reasonCategory = :reason', { reason: query.reason });
    }

    return qb.getMany();
  }

  async reviewFlag(
    flagId: string,
    dto: ReviewGigFlagDto,
    admin: User,
  ): Promise<GigFlag> {
    if (!Object.values(GigFlagAdminAction).includes(dto.action)) {
      throw new BadRequestException('Select a valid review action.');
    }

    return this.dataSource.transaction(async (manager) => {
      const flag = await manager.findOne(GigFlag, {
        where: { id: flagId },
        relations: ['gig', 'flaggedBy'],
      });
      if (!flag) {
        throw new NotFoundException(`Gig flag with ID ${flagId} not found`);
      }

      if (dto.action === GigFlagAdminAction.DISMISS) {
        flag.status = GigFlagStatus.DISMISSED;
      } else {
        flag.status = GigFlagStatus.UNDER_REVIEW;
      }
      if (dto.action === GigFlagAdminAction.SUSPEND_GIG) {
        flag.gig.isHidden = true;
        await manager.save(Gig, flag.gig);
      }
      flag.reviewedAt = new Date();
      flag.reviewedById = admin.id;
      flag.adminAction = dto.action;
      await manager.save(GigFlag, flag);
      await manager.save(
        GigFlagAdminAudit,
        manager.create(GigFlagAdminAudit, {
          flag,
          adminId: admin.id,
          action: dto.action,
        }),
      );
      return flag;
    });
  }
}
