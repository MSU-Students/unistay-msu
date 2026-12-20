import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Gig, GigApplication } from './entities/gig.entity';
import { GigsService } from './gigs.service';
import { GigsController } from './gigs.controller';
import { Role } from '../../common/enums/role.enum';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';

describe('GigsService activity metrics', () => {
  let service: GigsService;
  let queryBuilder: {
    select: jest.Mock;
    addSelect: jest.Mock;
    where: jest.Mock;
    andWhere: jest.Mock;
    groupBy: jest.Mock;
    orderBy: jest.Mock;
    getRawMany: jest.Mock;
  };

  beforeEach(() => {
    queryBuilder = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([
        { category: 'Cleaning', count: '2' },
        { category: 'Tutoring', count: '1' },
      ]),
    };
    const gigRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };
    service = new GigsService(
      gigRepository as unknown as Repository<Gig>,
      {} as Repository<GigApplication>,
    );
  });

  it('filters by inclusive calendar dates and aggregates category counts', async () => {
    const result = await service.getActivityMetrics('2026-03-01', '2026-03-07');

    expect(queryBuilder.where).toHaveBeenCalledWith(
      'gig.createdAt >= :startDate',
      { startDate: new Date('2026-03-01T00:00:00.000Z') },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'gig.createdAt < :endDateExclusive',
      { endDateExclusive: new Date('2026-03-08T00:00:00.000Z') },
    );
    expect(queryBuilder.groupBy).toHaveBeenCalledWith('gig.category');
    expect(result).toEqual({
      total: 3,
      categories: [
        { category: 'Cleaning', count: 2 },
        { category: 'Tutoring', count: 1 },
      ],
      filters: { startDate: '2026-03-01', endDate: '2026-03-07' },
    });
  });

  it('rejects invalid dates and ranges with an end before the start', async () => {
    await expect(
      service.getActivityMetrics('2026-02-30', '2026-03-07'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.getActivityMetrics('2026-03-08', '2026-03-07'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns an empty breakdown when the selected period has no gigs', async () => {
    queryBuilder.getRawMany.mockResolvedValue([]);

    await expect(
      service.getActivityMetrics('2026-03-01', '2026-03-07'),
    ).resolves.toMatchObject({ total: 0, categories: [] });
  });

  it('requires the University Admin role on the metrics endpoint', () => {
    const roles = Reflect.getMetadata(
      ROLES_KEY,
      GigsController.prototype.getActivityMetrics,
    );
    expect(roles).toEqual([Role.UNIVERSITY_ADMIN]);
  });
});
