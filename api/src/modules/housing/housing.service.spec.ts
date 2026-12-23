import { describe, test } from '@jest/globals';
import * as assert from 'node:assert/strict';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { HousingService } from './housing.service';
import { Role } from '../../common/enums/role.enum';
import { User } from '../users/entities/user.entity';

describe('HousingService invoice property authorization', () => {
  const createService = (property: unknown) =>
    new HousingService(
      { findOne: jest.fn().mockResolvedValue(property) } as any,
      {} as any,
      {} as any,
      {} as any,
    );

  test('allows a manager to access an assigned property', async () => {
    const property = { id: 'property-1', manager: { id: 'manager-1' } };
    const service = createService(property);

    assert.equal(
      await service.findInvoiceProperty('property-1', {
        id: 'manager-1',
        role: Role.PROPERTY_MANAGER,
      } as User),
      property,
    );
  });

  test('forbids a manager from accessing another manager property', async () => {
    const service = createService({
      id: 'property-1',
      manager: { id: 'another-manager' },
    });

    await assert.rejects(
      service.findInvoiceProperty('property-1', {
        id: 'manager-1',
        role: Role.PROPERTY_MANAGER,
      } as User),
      ForbiddenException,
    );
  });

  test('allows university admins and returns not found for missing properties', async () => {
    const property = { id: 'property-1', manager: { id: 'manager-1' } };
    const service = createService(property);

    assert.equal(
      await service.findInvoiceProperty('property-1', {
        id: 'admin-1',
        role: Role.UNIVERSITY_ADMIN,
      } as User),
      property,
    );
    await assert.rejects(
      createService(null).findInvoiceProperty('missing-property', {
        id: 'admin-1',
        role: Role.UNIVERSITY_ADMIN,
      } as User),
      NotFoundException,
    );
  });
});
