import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Role } from '../../common/enums/role.enum';
import { User } from '../users/entities/user.entity';
import { GigActivityAction, GigActivityLog } from './entities/gig-activity-log.entity';
import { Gig, GigDisputeStatus, GigStatus } from './entities/gig.entity';
import { GigActivityQueryDto } from './dto/gigs-admin.dto';

export interface GigComplianceReport {
  totalCreated: number;
  totalCompleted: number;
  totalDisputed: number;
  generatedAt: string;
}

export function formatGigComplianceReportCsv(
  report: GigComplianceReport,
): string {
  const rows: unknown[][] = [
    ['Metric', 'Value'],
    ['Total gigs created', report.totalCreated],
    ['Total completed gigs', report.totalCompleted],
    ['Total disputed gigs', report.totalDisputed],
    ['Generated at', report.generatedAt],
  ];

  return rows
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');
}

function escapeCsvCell(value: unknown): string {
  const text = String(value ?? '');
  const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export interface GigActivityListItem {
  id: string;
  admin: Pick<User, 'id' | 'fullName'>;
  gig: Pick<Gig, 'id' | 'title'>;
  action: GigActivityAction;
  details: Record<string, unknown> | null;
  createdAt: Date;
}

@Injectable()
export class GigsComplianceService {
  constructor(
    @InjectRepository(Gig)
    private readonly gigRepo: Repository<Gig>,
    @InjectRepository(GigActivityLog)
    private readonly activityRepo: Repository<GigActivityLog>,
    private readonly dataSource: DataSource,
  ) {}

  async getComplianceReport(): Promise<GigComplianceReport> {
    const [totalCreated, totalCompleted, disputedResult] = await Promise.all([
      this.gigRepo.count(),
      this.gigRepo.count({ where: { status: GigStatus.COMPLETED } }),
      this.activityRepo
        .createQueryBuilder('activity')
        .innerJoin('activity.gig', 'gig')
        .select('COUNT(DISTINCT gig.id)', 'count')
        .where('activity.action = :action', {
          action: GigActivityAction.DISPUTE_OPENED,
        })
        .getRawOne<{ count?: string | number }>(),
    ]);

    return {
      totalCreated,
      totalCompleted,
      totalDisputed: Number(disputedResult?.count ?? 0),
      generatedAt: new Date().toISOString(),
    };
  }

  async exportComplianceReportCsv(): Promise<string> {
    return formatGigComplianceReportCsv(await this.getComplianceReport());
  }

  async getActivityHistory(query: GigActivityQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const queryBuilder = this.activityRepo
      .createQueryBuilder('activity')
      .leftJoinAndSelect('activity.admin', 'admin')
      .leftJoinAndSelect('activity.gig', 'gig')
      .orderBy('activity.createdAt', 'DESC')
      .addOrderBy('activity.id', 'DESC');

    if (query.gigId) {
      queryBuilder.andWhere('gig.id = :gigId', { gigId: query.gigId });
    }

    if (query.action) {
      queryBuilder.andWhere('activity.action = :action', {
        action: query.action,
      });
    }

    const [logs, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const items: GigActivityListItem[] = logs.map((log) => ({
      id: log.id,
      admin: {
        id: log.admin.id,
        fullName: log.admin.fullName,
      },
      gig: {
        id: log.gig.id,
        title: log.gig.title,
      },
      action: log.action,
      details: log.details ?? null,
      createdAt: log.createdAt,
    }));

    return { items, total, page, limit };
  }

  async flagGig(gigId: string, admin: User, reason?: string): Promise<Gig> {
    return this.recordAction(
      gigId,
      admin,
      GigActivityAction.GIG_FLAGGED,
      this.reasonDetails('reason', reason),
      (gig) => {
        if (gig.isFlagged) {
          throw new ConflictException('Gig is already flagged.');
        }
        gig.isFlagged = true;
      },
    );
  }

  async unflagGig(gigId: string, admin: User): Promise<Gig> {
    return this.recordAction(
      gigId,
      admin,
      GigActivityAction.GIG_UNFLAGGED,
      null,
      (gig) => {
        if (!gig.isFlagged) {
          throw new ConflictException('Gig is not flagged.');
        }
        gig.isFlagged = false;
      },
    );
  }

  async openDispute(gigId: string, admin: User, reason?: string): Promise<Gig> {
    return this.recordAction(
      gigId,
      admin,
      GigActivityAction.DISPUTE_OPENED,
      this.reasonDetails('reason', reason),
      (gig) => {
        if (gig.disputeStatus === GigDisputeStatus.OPEN) {
          throw new ConflictException('Gig already has an open dispute.');
        }
        gig.disputeStatus = GigDisputeStatus.OPEN;
        gig.firstDisputedAt = gig.firstDisputedAt ?? new Date();
      },
    );
  }

  async resolveDispute(
    gigId: string,
    admin: User,
    resolutionNotes?: string,
  ): Promise<Gig> {
    return this.recordAction(
      gigId,
      admin,
      GigActivityAction.DISPUTE_RESOLVED,
      this.reasonDetails('resolutionNotes', resolutionNotes),
      (gig) => {
        if (gig.disputeStatus !== GigDisputeStatus.OPEN) {
          throw new ConflictException('Gig does not have an open dispute.');
        }
        gig.disputeStatus = GigDisputeStatus.RESOLVED;
      },
    );
  }

  private async recordAction(
    gigId: string,
    admin: User,
    action: GigActivityAction,
    details: Record<string, string> | null,
    updateGig: (gig: Gig) => void,
  ): Promise<Gig> {
    if (admin.role !== Role.UNIVERSITY_ADMIN) {
      throw new ForbiddenException('Only university administrators can moderate gigs.');
    }

    return this.dataSource.transaction(async (manager) => {
      const gigRepo = manager.getRepository(Gig);
      const activityRepo = manager.getRepository(GigActivityLog);
      const gig = await gigRepo.findOne({
        where: { id: gigId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!gig) {
        throw new NotFoundException(`Gig with ID ${gigId} not found`);
      }

      updateGig(gig);
      await gigRepo.save(gig);
      await activityRepo.save(
        activityRepo.create({
          admin,
          gig,
          action,
          details: details ?? undefined,
        }),
      );

      return gig;
    });
  }

  private reasonDetails(
    key: string,
    value?: string,
  ): Record<string, string> | null {
    const normalizedValue = value?.trim();
    return normalizedValue ? { [key]: normalizedValue } : null;
  }
}
