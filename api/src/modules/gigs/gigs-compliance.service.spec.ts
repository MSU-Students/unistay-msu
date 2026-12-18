import { ConflictException, ForbiddenException } from '@nestjs/common';
import { describe, expect, jest, test } from '@jest/globals';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Role } from '../../common/enums/role.enum';
import { User } from '../users/entities/user.entity';
import { GigActivityAction, GigActivityLog } from './entities/gig-activity-log.entity';
import { Gig, GigDisputeStatus, GigStatus } from './entities/gig.entity';
import { GigActivityQueryDto } from './dto/gigs-admin.dto';
import {
  formatGigComplianceReportCsv,
  GigsComplianceService,
} from './gigs-compliance.service';

class ActivityQueryBuilder {
  private reportAction?: GigActivityAction;
  private filterAction?: GigActivityAction;
  private filterGigId?: string;
  private offset = 0;
  private pageSize = Number.MAX_SAFE_INTEGER;
  private readonly orderings: Array<{
    column: string;
    direction: 'ASC' | 'DESC';
  }> = [];

  constructor(
    private readonly logs: GigActivityLog[],
    private readonly onSelect?: (expression: string) => void,
    private readonly onReportAction?: (action: GigActivityAction) => void,
  ) {}

  innerJoin(): this {
    return this;
  }

  leftJoinAndSelect(): this {
    return this;
  }

  select(expression: string): this {
    this.onSelect?.(expression);
    return this;
  }

  where(_condition: string, parameters: { action: GigActivityAction }): this {
    this.reportAction = parameters.action;
    this.onReportAction?.(parameters.action);
    return this;
  }

  andWhere(
    condition: string,
    parameters: { gigId?: string; action?: GigActivityAction },
  ): this {
    if (condition === 'gig.id = :gigId') {
      this.filterGigId = parameters.gigId;
    } else if (condition === 'activity.action = :action') {
      this.filterAction = parameters.action;
    }
    return this;
  }

  orderBy(column: string, direction: 'ASC' | 'DESC'): this {
    this.orderings.push({ column, direction });
    return this;
  }

  addOrderBy(column: string, direction: 'ASC' | 'DESC'): this {
    return this.orderBy(column, direction);
  }

  skip(offset: number): this {
    this.offset = offset;
    return this;
  }

  take(pageSize: number): this {
    this.pageSize = pageSize;
    return this;
  }

  async getRawOne(): Promise<{ count: string }> {
    const gigIds = new Set(
      this.logs
        .filter((log) => log.action === this.reportAction)
        .map((log) => log.gig.id),
    );
    return { count: String(gigIds.size) };
  }

  async getManyAndCount(): Promise<[GigActivityLog[], number]> {
    const matchingLogs = this.logs
      .filter(
        (log) =>
          (!this.filterGigId || log.gig.id === this.filterGigId) &&
          (!this.filterAction || log.action === this.filterAction),
      )
      .sort((left, right) => {
        for (const ordering of this.orderings) {
          const comparison =
            ordering.column === 'activity.createdAt'
              ? left.createdAt.getTime() - right.createdAt.getTime()
              : left.id.localeCompare(right.id);
          if (comparison !== 0) {
            return ordering.direction === 'DESC' ? -comparison : comparison;
          }
        }
        return 0;
      });

    return [
      matchingLogs.slice(this.offset, this.offset + this.pageSize),
      matchingLogs.length,
    ];
  }
}

function makeActivityLog(
  id: string,
  gigId: string,
  action: GigActivityAction,
  createdAt: Date,
): GigActivityLog {
  return {
    id,
    gig: { id: gigId, title: `Gig ${gigId}` } as Gig,
    admin: { id: 'admin-id', fullName: 'Admin' } as User,
    action,
    details: null,
    createdAt,
  } as GigActivityLog;
}

function createModerationHarness(
  initialGig: Partial<Gig> = {},
  failActivitySave = false,
) {
  let persistedGig = {
    id: 'gig-id',
    title: 'Test gig',
    status: GigStatus.OPEN,
    isFlagged: false,
    disputeStatus: GigDisputeStatus.NONE,
    firstDisputedAt: undefined,
    ...initialGig,
  } as Gig;
  const activities: GigActivityLog[] = [];
  const lockModes: string[] = [];
  const transactionRepositoryTypes: unknown[] = [];
  let transactionCount = 0;
  let gigSaveAttempts = 0;
  let activitySaveAttempts = 0;

  const gigRepo = {
    count: async (options?: { where?: { status?: GigStatus } }) =>
      options?.where?.status
        ? Number(persistedGig.status === options.where.status)
        : 1,
  } as unknown as Repository<Gig>;
  const activityRepo = {
    createQueryBuilder: () => new ActivityQueryBuilder(activities),
  } as unknown as Repository<GigActivityLog>;
  const dataSource = {
    transaction: async (
      operation: (manager: EntityManager) => Promise<unknown>,
    ) => {
      transactionCount += 1;
      const workingGig = { ...persistedGig };
      let stagedGig: Gig | undefined;
      const stagedActivities: GigActivityLog[] = [];
      const gigTransactionRepo = {
        findOne: async (options: { lock?: { mode?: string } }) => {
          lockModes.push(options.lock?.mode ?? '');
          return workingGig;
        },
        save: async (gig: Gig) => {
          gigSaveAttempts += 1;
          stagedGig = { ...gig };
          return gig;
        },
      };
      const activityTransactionRepo = {
        create: (activity: Partial<GigActivityLog>) => activity,
        save: async (activity: Partial<GigActivityLog>) => {
          activitySaveAttempts += 1;
          if (failActivitySave) {
            throw new Error('Simulated activity-log save failure');
          }
          const log = {
            ...activity,
            id: `activity-${activities.length + stagedActivities.length + 1}`,
            createdAt: new Date(
              Date.UTC(
                2026,
                0,
                1,
                0,
                0,
                activities.length + stagedActivities.length,
              ),
            ),
          } as GigActivityLog;
          stagedActivities.push(log);
          return log;
        },
      };
      const manager = {
        getRepository: (entity: unknown) => {
          transactionRepositoryTypes.push(entity);
          if (entity === Gig) {
            return gigTransactionRepo;
          }
          if (entity === GigActivityLog) {
            return activityTransactionRepo;
          }
          throw new Error('Unexpected transaction repository');
        },
      };

      const result = await operation(manager as unknown as EntityManager);
      if (stagedGig) {
        persistedGig = stagedGig;
      }
      activities.push(...stagedActivities);
      return result;
    },
  } as unknown as DataSource;
  const service = new GigsComplianceService(gigRepo, activityRepo, dataSource);

  return {
    service,
    activities,
    lockModes,
    transactionRepositoryTypes,
    getGig: () => persistedGig,
    getTransactionCount: () => transactionCount,
    getGigSaveAttempts: () => gigSaveAttempts,
    getActivitySaveAttempts: () => activitySaveAttempts,
  };
}

describe('GigsComplianceService', () => {
  test('reports all created, currently completed, and ever-disputed gigs', async () => {
    let selectedCountExpression = '';
    let disputedAction: GigActivityAction | undefined;
    const logs = [
      makeActivityLog(
        'open-1',
        'gig-a',
        GigActivityAction.DISPUTE_OPENED,
        new Date('2026-01-01T00:00:00Z'),
      ),
      makeActivityLog(
        'resolved-1',
        'gig-a',
        GigActivityAction.DISPUTE_RESOLVED,
        new Date('2026-01-02T00:00:00Z'),
      ),
      makeActivityLog(
        'open-2',
        'gig-a',
        GigActivityAction.DISPUTE_OPENED,
        new Date('2026-01-03T00:00:00Z'),
      ),
      makeActivityLog(
        'open-3',
        'gig-b',
        GigActivityAction.DISPUTE_OPENED,
        new Date('2026-01-04T00:00:00Z'),
      ),
    ];
    const countOptions: Array<
      { where?: { status?: GigStatus } } | undefined
    > = [];
    const gigRepo = {
      count: async (options?: { where?: { status?: GigStatus } }) => {
        countOptions.push(options);
        return options?.where?.status === GigStatus.COMPLETED ? 4 : 12;
      },
    } as unknown as Repository<Gig>;
    const activityRepo = {
      createQueryBuilder: () =>
        new ActivityQueryBuilder(logs, (expression) => {
          selectedCountExpression = expression;
        }, (action) => {
          disputedAction = action;
        }),
    } as unknown as Repository<GigActivityLog>;
    const service = new GigsComplianceService(
      gigRepo,
      activityRepo,
      {} as DataSource,
    );

    const report = await service.getComplianceReport();

    expect(report.totalCreated).toBe(12);
    expect(report.totalCompleted).toBe(4);
    expect(report.totalDisputed).toBe(2);
    expect(selectedCountExpression).toBe('COUNT(DISTINCT gig.id)');
    expect(countOptions).toEqual([
      undefined,
      { where: { status: GigStatus.COMPLETED } },
    ]);
    expect(disputedAction).toBe(GigActivityAction.DISPUTE_OPENED);
  });

  test('exports report values and generated timestamp using the report method', async () => {
    const report = {
      totalCreated: 12,
      totalCompleted: 4,
      totalDisputed: 2,
      generatedAt: '2026-12-18T01:00:00.000Z',
    };
    const service = new GigsComplianceService(
      {} as Repository<Gig>,
      {} as Repository<GigActivityLog>,
      {} as DataSource,
    );
    const getReport = jest
      .spyOn(service, 'getComplianceReport')
      .mockResolvedValue(report);

    const csv = await service.exportComplianceReportCsv();

    expect(getReport).toHaveBeenCalledTimes(1);
    expect(csv).toBe(
      [
        '"Metric","Value"',
        '"Total gigs created","12"',
        '"Total completed gigs","4"',
        '"Total disputed gigs","2"',
        '"Generated at","2026-12-18T01:00:00.000Z"',
      ].join('\r\n'),
    );
  });

  test('quotes CSV values and neutralizes spreadsheet formulas', () => {
    const csv = formatGigComplianceReportCsv({
      totalCreated: 1,
      totalCompleted: 0,
      totalDisputed: 0,
      generatedAt: '=SUM("a,b")\r\nnext line',
    });

    expect(csv).toContain('"Generated at","\'=SUM(""a,b"")\r\nnext line"');
  });

  test('saves flag state and its audit record using the authenticated admin', async () => {
    const gig = {
      id: 'gig-id',
      isFlagged: false,
      disputeStatus: GigDisputeStatus.NONE,
    } as Gig;
    const admin = {
      id: 'admin-id',
      role: Role.UNIVERSITY_ADMIN,
    } as User;
    let savedActivity: Partial<GigActivityLog> | undefined;
    let transactionCount = 0;
    const gigRepo = {
      findOne: async () => gig,
      save: async (value: Gig) => value,
    };
    const activityRepo = {
      create: (value: Partial<GigActivityLog>) => value,
      save: async (value: Partial<GigActivityLog>) => {
        savedActivity = value;
        return value;
      },
    };
    const manager = {
      getRepository: (entity: unknown) =>
        entity === Gig ? gigRepo : activityRepo,
    };
    const dataSource = {
      transaction: async (
        operation: (manager: EntityManager) => Promise<Gig>,
      ) => {
        transactionCount += 1;
        return operation(manager as unknown as EntityManager);
      },
    } as unknown as DataSource;
    const service = new GigsComplianceService(
      gigRepo as unknown as Repository<Gig>,
      activityRepo as unknown as Repository<GigActivityLog>,
      dataSource,
    );

    await service.flagGig(gig.id, admin, '  Needs review  ');

    expect(transactionCount).toBe(1);
    expect(gig.isFlagged).toBe(true);
    expect(savedActivity?.admin).toBe(admin);
    expect(savedActivity?.action).toBe(GigActivityAction.GIG_FLAGGED);
    expect(savedActivity?.details).toEqual({ reason: 'Needs review' });
  });

  test('reopens disputes without replacing the first-disputed time or double-counting the gig', async () => {
    const harness = createModerationHarness();
    const admin = {
      id: 'admin-id',
      role: Role.UNIVERSITY_ADMIN,
    } as User;

    await harness.service.openDispute('gig-id', admin, 'Reported issue');
    const firstDisputedAt = harness.getGig().firstDisputedAt;
    await harness.service.resolveDispute(
      'gig-id',
      admin,
      'Resolved after review',
    );
    await harness.service.openDispute('gig-id', admin, 'Issue returned');

    expect(harness.getGig().disputeStatus).toBe(GigDisputeStatus.OPEN);
    expect(harness.getGig().firstDisputedAt).toEqual(firstDisputedAt);
    const history = await harness.service.getActivityHistory(
      new GigActivityQueryDto(),
    );
    expect(history.items.map((activity) => activity.action)).toEqual([
      GigActivityAction.DISPUTE_OPENED,
      GigActivityAction.DISPUTE_RESOLVED,
      GigActivityAction.DISPUTE_OPENED,
    ]);
    expect(history.items.map((activity) => activity.id)).toEqual([
      'activity-3',
      'activity-2',
      'activity-1',
    ]);

    const report = await harness.service.getComplianceReport();
    expect(report.totalDisputed).toBe(1);
    expect(harness.activities.map((activity) => activity.action)).toEqual([
      GigActivityAction.DISPUTE_OPENED,
      GigActivityAction.DISPUTE_RESOLVED,
      GigActivityAction.DISPUTE_OPENED,
    ]);
  });

  test('rejects flagging a gig that is already flagged', async () => {
    const harness = createModerationHarness({ isFlagged: true });

    await expect(
      harness.service.flagGig('gig-id', {
        id: 'admin-id',
        role: Role.UNIVERSITY_ADMIN,
      } as User),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(harness.getGig().isFlagged).toBe(true);
    expect(harness.activities).toHaveLength(0);
  });

  test('rejects unflagging a gig that is not flagged', async () => {
    const harness = createModerationHarness({ isFlagged: false });

    await expect(
      harness.service.unflagGig('gig-id', {
        id: 'admin-id',
        role: Role.UNIVERSITY_ADMIN,
      } as User),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(harness.getGig().isFlagged).toBe(false);
    expect(harness.activities).toHaveLength(0);
  });

  test('rejects opening a dispute that is already open', async () => {
    const harness = createModerationHarness({
      disputeStatus: GigDisputeStatus.OPEN,
    });

    await expect(
      harness.service.openDispute('gig-id', {
        id: 'admin-id',
        role: Role.UNIVERSITY_ADMIN,
      } as User),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(harness.getGig().disputeStatus).toBe(GigDisputeStatus.OPEN);
    expect(harness.activities).toHaveLength(0);
  });

  test('rejects resolving a dispute that is not open', async () => {
    const harness = createModerationHarness({
      disputeStatus: GigDisputeStatus.NONE,
    });

    await expect(
      harness.service.resolveDispute('gig-id', {
        id: 'admin-id',
        role: Role.UNIVERSITY_ADMIN,
      } as User),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(harness.getGig().disputeStatus).toBe(GigDisputeStatus.NONE);
    expect(harness.activities).toHaveLength(0);
  });

  test('rolls back the gig change when saving its activity record fails', async () => {
    const harness = createModerationHarness({}, true);

    await expect(
      harness.service.flagGig('gig-id', {
        id: 'admin-id',
        role: Role.UNIVERSITY_ADMIN,
      } as User),
    ).rejects.toThrow('Simulated activity-log save failure');

    expect(harness.getGig().isFlagged).toBe(false);
    expect(harness.activities).toHaveLength(0);
    expect(harness.getGigSaveAttempts()).toBe(1);
    expect(harness.getActivitySaveAttempts()).toBe(1);
    expect(harness.transactionRepositoryTypes).toEqual([
      Gig,
      GigActivityLog,
    ]);
    expect(harness.lockModes).toEqual(['pessimistic_write']);
    expect(harness.getTransactionCount()).toBe(1);
  });

  test('paginates activity and filters by gig and action with stable ordering', async () => {
    const logs = [
      makeActivityLog(
        'log-5',
        'gig-a',
        GigActivityAction.GIG_FLAGGED,
        new Date('2026-01-03T00:00:00Z'),
      ),
      makeActivityLog(
        'log-4',
        'gig-b',
        GigActivityAction.DISPUTE_OPENED,
        new Date('2026-01-02T00:00:00Z'),
      ),
      makeActivityLog(
        'log-3',
        'gig-a',
        GigActivityAction.DISPUTE_OPENED,
        new Date('2026-01-02T00:00:00Z'),
      ),
      makeActivityLog(
        'log-2',
        'gig-a',
        GigActivityAction.DISPUTE_OPENED,
        new Date('2026-01-01T00:00:00Z'),
      ),
      makeActivityLog(
        'log-1',
        'gig-a',
        GigActivityAction.GIG_UNFLAGGED,
        new Date('2025-12-31T00:00:00Z'),
      ),
    ];
    const activityRepo = {
      createQueryBuilder: () => new ActivityQueryBuilder(logs),
    } as unknown as Repository<GigActivityLog>;
    const service = new GigsComplianceService(
      {} as Repository<Gig>,
      activityRepo,
      {} as DataSource,
    );

    const firstPage = await service.getActivityHistory({
      page: 1,
      limit: 2,
    });
    const secondPage = await service.getActivityHistory({
      page: 2,
      limit: 2,
    });
    const filtered = await service.getActivityHistory({
      page: 1,
      limit: 10,
      gigId: 'gig-a',
      action: GigActivityAction.DISPUTE_OPENED,
    });

    expect(firstPage.items.map((activity) => activity.id)).toEqual([
      'log-5',
      'log-4',
    ]);
    expect(firstPage.total).toBe(5);
    expect(secondPage.items.map((activity) => activity.id)).toEqual([
      'log-3',
      'log-2',
    ]);
    expect(filtered.items.map((activity) => activity.id)).toEqual([
      'log-3',
      'log-2',
    ]);
    expect(filtered.total).toBe(2);
  });

  test('rejects moderation by users who are not university administrators', async () => {
    const dataSource = {
      transaction: async () => {
        throw new Error('Transaction should not start');
      },
    } as unknown as DataSource;
    const service = new GigsComplianceService(
      {} as Repository<Gig>,
      {} as Repository<GigActivityLog>,
      dataSource,
    );

    await expect(
      service.flagGig('gig-id', { role: Role.STUDENT } as User),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
