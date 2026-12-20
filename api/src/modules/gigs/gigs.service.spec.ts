import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GigFlagReason, GigFlagStatus } from './entities/gig-flag.entity';
import { Role } from '../../common/enums/role.enum';
import { RolesGuard } from '../../common/guards/roles.guard';
import { GigsController } from './gigs.controller';
import { GigsService } from './gigs.service';

describe('GigsService flagging', () => {
  const gig = { id: 'gig-1', isHidden: false };
  const reporter = { id: 'student-1', role: Role.STUDENT };
  let service: GigsService;
  let flagRepo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    createQueryBuilder: jest.Mock;
  };
  let gigRepo: { findOne: jest.Mock; save: jest.Mock; createQueryBuilder: jest.Mock };

  beforeEach(() => {
    gigRepo = {
      findOne: jest.fn().mockResolvedValue(gig),
      save: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    flagRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((input) => input),
      save: jest.fn(async (input) => ({ id: 'flag-1', ...input })),
      createQueryBuilder: jest.fn(),
    };
    service = new GigsService(
      gigRepo as any,
      {} as any,
      flagRepo as any,
      {} as any,
    );
  });

  test('requires details for the Other reason', async () => {
    await expect(
      service.createFlag(
        'gig-1',
        { reasonCategory: GigFlagReason.OTHER },
        reporter as any,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(flagRepo.save).not.toHaveBeenCalled();
  });

  test('returns an existing active flag instead of creating a duplicate', async () => {
    const existingFlag = { id: 'existing', status: GigFlagStatus.PENDING_REVIEW };
    flagRepo.findOne.mockResolvedValue(existingFlag);

    const result = await service.createFlag(
      'gig-1',
      { reasonCategory: GigFlagReason.SAFETY_CONCERN },
      reporter as any,
    );

    expect(result).toEqual({ flag: existingFlag, alreadyFlagged: true });
    expect(flagRepo.save).not.toHaveBeenCalled();
  });

  test('creates a validated flag and trims optional details', async () => {
    const result = await service.createFlag(
      'gig-1',
      {
        reasonCategory: GigFlagReason.POLICY_VIOLATION,
        details: '  brief context  ',
      },
      reporter as any,
    );

    expect(result.alreadyFlagged).toBe(false);
    expect(flagRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        gig,
        flaggedBy: reporter,
        reasonCategory: GigFlagReason.POLICY_VIOLATION,
        details: 'brief context',
        status: GigFlagStatus.PENDING_REVIEW,
      }),
    );
  });
});

describe('Gig flag queue access', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);
  const handler = GigsController.prototype.getFlagQueue;

  test('rejects non-admin users and permits university admins', () => {
    const context = (role: Role) => ({
      getHandler: () => handler,
      getClass: () => GigsController,
      switchToHttp: () => ({ getRequest: () => ({ user: { role } }) }),
    }) as any;

    expect(() => guard.canActivate(context(Role.STUDENT))).toThrow(ForbiddenException);
    expect(guard.canActivate(context(Role.UNIVERSITY_ADMIN))).toBe(true);
  });
});
