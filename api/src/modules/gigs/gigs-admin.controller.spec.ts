import 'reflect-metadata';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { describe, expect, test } from '@jest/globals';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { User } from '../users/entities/user.entity';
import { GigsAdminController } from './gigs-admin.controller';
import { GigsComplianceService } from './gigs-compliance.service';

const adminRouteNames: Array<
  | 'getComplianceReport'
  | 'exportComplianceReport'
  | 'getActivityHistory'
  | 'flagGig'
  | 'unflagGig'
  | 'openDispute'
  | 'resolveDispute'
> = [
  'getComplianceReport',
  'exportComplianceReport',
  'getActivityHistory',
  'flagGig',
  'unflagGig',
  'openDispute',
  'resolveDispute',
];

function createContext(handler: Function, role?: Role): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => GigsAdminController,
    switchToHttp: () => ({
      getRequest: () => ({
        user: role ? { role } : undefined,
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('GigsAdminController authorization', () => {
  test('applies JWT and university-admin guards to every admin route', () => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      GigsAdminController,
    ) as Function[];
    const rolesGuard = new RolesGuard(new Reflector());

    expect(guards).toEqual(
      expect.arrayContaining([JwtAuthGuard, RolesGuard]),
    );

    for (const routeName of adminRouteNames) {
      const handler = GigsAdminController.prototype[routeName] as Function;
      for (const role of [Role.STUDENT, Role.PROPERTY_MANAGER]) {
        expect(() =>
          rolesGuard.canActivate(createContext(handler, role)),
        ).toThrow(ForbiddenException);
      }
      expect(
        rolesGuard.canActivate(createContext(handler, Role.UNIVERSITY_ADMIN)),
      ).toBe(true);
    }

    const flagHandler = GigsAdminController.prototype.flagGig as Function;
    expect(() =>
      rolesGuard.canActivate(createContext(flagHandler)),
    ).toThrow(ForbiddenException);
  });

  test('forwards the authenticated admin as the moderation actor', async () => {
    const admin = {
      id: 'authenticated-admin-id',
      role: Role.UNIVERSITY_ADMIN,
    } as User;
    let recordedActor: User | undefined;
    let recordedReason: string | undefined;
    const complianceService = {
      flagGig: async (_gigId: string, actor: User, reason?: string) => {
        recordedActor = actor;
        recordedReason = reason;
      },
    } as unknown as GigsComplianceService;
    const controller = new GigsAdminController(complianceService);

    await controller.flagGig('gig-id', admin, { reason: 'review needed' });

    expect(recordedActor).toBe(admin);
    expect(recordedActor?.id).toBe('authenticated-admin-id');
    expect(recordedReason).toBe('review needed');
  });

  test('sends the compliance CSV with download headers', async () => {
    const csv = '"Metric","Value"\r\n"Total gigs created","12"';
    const service = {
      exportComplianceReportCsv: async () => csv,
    } as unknown as GigsComplianceService;
    const controller = new GigsAdminController(service);
    const headers: Record<string, string> = {};
    let responseStatus = 0;
    let responseBody = '';
    const response = {
      status(status: number) {
        responseStatus = status;
        return this;
      },
      setHeader(name: string, value: string) {
        headers[name] = value;
        return this;
      },
      send(body: string) {
        responseBody = body;
        return this;
      },
    } as unknown as Response;

    await controller.exportComplianceReport(response);

    expect(responseStatus).toBe(200);
    expect(headers['Content-Type']).toBe('text/csv; charset=utf-8');
    expect(headers['Content-Disposition']).toBe(
      'attachment; filename="gig-compliance-report.csv"',
    );
    expect(responseBody).toBe(csv);
  });
});
