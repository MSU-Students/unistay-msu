import { describe, test } from '@jest/globals';
import * as assert from 'node:assert/strict';
import { BillingService } from './billing.service';
import { Invoice, InvoiceStatus } from './entities/invoice.entity';
import { Role } from '../../common/enums/role.enum';
import { User } from '../users/entities/user.entity';

describe('BillingService property invoice filtering', () => {
  test('scopes all-invoices lookup to the property manager', async () => {
    const queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };
    const invoiceRepo = { createQueryBuilder: jest.fn(() => queryBuilder) };
    const service = new BillingService(
      invoiceRepo as any,
      {} as any,
      {} as any,
    );

    await service.findAllInvoices({
      id: 'manager-1',
      role: Role.PROPERTY_MANAGER,
    } as User);

    expect(queryBuilder.leftJoinAndSelect).toHaveBeenCalledWith(
      'property.manager',
      'propertyManager',
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'propertyManager.id = :managerId',
      { managerId: 'manager-1' },
    );
  });

  test('keeps university admins unfiltered', async () => {
    const queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };
    const invoiceRepo = { createQueryBuilder: jest.fn(() => queryBuilder) };
    const service = new BillingService(
      invoiceRepo as any,
      {} as any,
      {} as any,
    );

    await service.findAllInvoices({
      id: 'admin-1',
      role: Role.UNIVERSITY_ADMIN,
    } as User);

    expect(queryBuilder.andWhere).not.toHaveBeenCalled();
  });

  test('returns only queried property invoices with ledger relations', async () => {
    const invoice = {
      id: 'invoice-1',
      status: InvoiceStatus.UNPAID,
      totalAmount: 125,
      paidAmount: 0,
      dueDate: new Date(Date.now() + 86_400_000),
      tenant: { id: 'tenant-1' },
      property: { id: 'property-1' },
      unit: { id: 'unit-1' },
      payments: [],
    } as Invoice;
    const queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([invoice]),
    };
    const invoiceRepo = { createQueryBuilder: jest.fn(() => queryBuilder) };
    const housingService = { findInvoiceProperty: jest.fn().mockResolvedValue({ id: 'property-1' }) };
    const service = new BillingService(
      invoiceRepo as any,
      {} as any,
      housingService as any,
    );
    const manager = { id: 'manager-1', role: Role.PROPERTY_MANAGER } as User;

    const result = await service.findInvoicesByProperty('property-1', manager);

    assert.deepEqual(result, [invoice]);
    expect(queryBuilder.where).toHaveBeenCalledWith(
      'property.id = :propertyId',
      { propertyId: 'property-1' },
    );
    expect(queryBuilder.leftJoinAndSelect).toHaveBeenNthCalledWith(
      1,
      'invoice.tenant',
      'tenant',
    );
    expect(queryBuilder.leftJoinAndSelect).toHaveBeenNthCalledWith(
      2,
      'invoice.property',
      'property',
    );
    expect(queryBuilder.leftJoinAndSelect).toHaveBeenNthCalledWith(
      3,
      'invoice.unit',
      'unit',
    );
    expect(queryBuilder.leftJoinAndSelect).toHaveBeenNthCalledWith(
      4,
      'invoice.payments',
      'payments',
    );
    expect(housingService.findInvoiceProperty).toHaveBeenCalledWith(
      'property-1',
      manager,
    );
  });

  test('does not query invoices when property authorization fails', async () => {
    const forbidden = new Error('forbidden');
    const invoiceRepo = { createQueryBuilder: jest.fn() };
    const housingService = {
      findInvoiceProperty: jest.fn().mockRejectedValue(forbidden),
    };
    const service = new BillingService(
      invoiceRepo as any,
      {} as any,
      housingService as any,
    );

    await assert.rejects(
      service.findInvoicesByProperty('property-2', {
        id: 'manager-1',
        role: Role.PROPERTY_MANAGER,
      } as User),
      (error) => error === forbidden,
    );
    assert.equal(invoiceRepo.createQueryBuilder.mock.calls.length, 0);
  });
});
