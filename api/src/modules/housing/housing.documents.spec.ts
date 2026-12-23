import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import { HousingService } from './housing.service';
import { Role } from '../../common/enums/role.enum';

describe('Housing application documents', () => {
  let service: HousingService;
  let applicationRepo: any;
  let documentRepo: any;
  let storageService: any;
  let documents: any[];
  const applicant = { id: 'applicant-id', role: Role.STUDENT };
  const application = {
    id: 'application-id',
    applicant,
    property: { manager: { id: 'manager-id' } },
  };

  beforeEach(() => {
    documents = [];
    applicationRepo = {
      findOne: jest.fn(async () => application),
      manager: {
        transaction: jest.fn(async (runInTransaction: any) =>
          runInTransaction({
            findOne: jest.fn(async () => application),
            getRepository: jest.fn(() => documentRepo),
          }),
        ),
      },
    };
    documentRepo = {
      count: jest.fn(async () => documents.length),
      create: jest.fn((document: any) => document),
      save: jest.fn(async (created: any[]) => {
        const saved = created.map((document, index) => ({
          ...document,
          id: `document-${documents.length + index + 1}`,
          uploadedAt: new Date('2026-01-01T00:00:00.000Z'),
        }));
        documents.push(...saved);
        return saved;
      }),
      find: jest.fn(async () => documents),
      findOne: jest.fn(async ({ where }: any) =>
        documents.find((document) => document.id === where.id) ?? null,
      ),
      remove: jest.fn(async (document: any) => {
        documents = documents.filter((saved) => saved.id !== document.id);
      }),
    };
    storageService = {
      uploadPrivateFile: jest.fn(async (_file: any, ref: string) => ref),
      getPrivateFile: jest.fn(async () => Buffer.from('image-content')),
      deletePrivateFile: jest.fn(async () => undefined),
    };
    service = new HousingService(
      {} as any,
      {} as any,
      applicationRepo,
      {} as any,
      documentRepo,
      storageService,
    );
  });

  const pngFile = (name = 'proof.png') => {
    const signature = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    return {
      originalname: name,
      mimetype: 'image/png',
      size: signature.length,
      buffer: signature,
    };
  };

  test('stores valid images and returns metadata with an authorized file reference', async () => {
    const result = await service.uploadApplicationDocuments(
      application.id,
      [pngFile(), pngFile()],
      applicant as any,
    );

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      applicationId: application.id,
      filename: 'proof.png',
      mimeType: 'image/png',
      fileSize: 8,
      fileReference: `/api/v1/housing/applications/${application.id}/documents/document-1/file`,
    });
    expect(storageService.uploadPrivateFile).toHaveBeenCalledTimes(2);
  });

  test('rejects unsupported content and oversized images before storage', async () => {
    const spoofedImage = { ...pngFile(), buffer: Buffer.from('not an image') };
    spoofedImage.size = spoofedImage.buffer.length;
    await expect(
      service.uploadApplicationDocuments(
        application.id,
        [spoofedImage],
        applicant as any,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const oversizedImage = {
      ...pngFile(),
      buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
      size: 5 * 1024 * 1024 + 1,
    };
    await expect(
      service.uploadApplicationDocuments(
        application.id,
        [oversizedImage],
        applicant as any,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storageService.uploadPrivateFile).not.toHaveBeenCalled();
  });

  test('enforces the application document limit', async () => {
    documentRepo.count.mockResolvedValue(4);
    await expect(
      service.uploadApplicationDocuments(
        application.id,
        [pngFile(), pngFile()],
        applicant as any,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storageService.uploadPrivateFile).not.toHaveBeenCalled();
  });

  test('blocks another applicant from reading or uploading documents', async () => {
    await service.uploadApplicationDocuments(
      application.id,
      [pngFile()],
      applicant as any,
    );
    const anotherUser = { id: 'another-applicant', role: Role.STUDENT };
    await expect(
      service.uploadApplicationDocuments(
        application.id,
        [pngFile()],
        anotherUser as any,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.findApplicationDocuments(application.id, anotherUser as any),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.getApplicationDocumentFile(
        application.id,
        'document-1',
        anotherUser as any,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.deleteApplicationDocument(
        application.id,
        'document-1',
        anotherUser as any,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(storageService.uploadPrivateFile).toHaveBeenCalledTimes(1);
    expect(storageService.deletePrivateFile).not.toHaveBeenCalled();
  });

  test('allows an assigned manager to retrieve but not an unassigned manager', async () => {
    const manager = { id: 'manager-id', role: Role.PROPERTY_MANAGER };
    await expect(
      service.findApplicationDocuments(application.id, manager as any),
    ).resolves.toEqual([]);

    await expect(
      service.findApplicationDocuments(application.id, {
        id: 'other-manager',
        role: Role.PROPERTY_MANAGER,
      } as any),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  test('deletes the stored object and metadata', async () => {
    await service.uploadApplicationDocuments(
      application.id,
      [pngFile()],
      applicant as any,
    );

    await service.deleteApplicationDocument(
      application.id,
      'document-1',
      applicant as any,
    );

    expect(storageService.deletePrivateFile).toHaveBeenCalledWith(
      expect.stringMatching(
        new RegExp(`^housing-applications/${application.id}/`),
      ),
    );
    expect(documents).toHaveLength(0);
  });

  test('reports missing applications and documents', async () => {
    applicationRepo.findOne.mockResolvedValue(null);
    await expect(
      service.findApplicationDocuments('missing', applicant as any),
    ).rejects.toBeInstanceOf(NotFoundException);

    applicationRepo.findOne.mockResolvedValue(application);
    await expect(
      service.getApplicationDocumentFile(
        application.id,
        'missing-document',
        applicant as any,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  test('propagates storage failures and does not persist metadata', async () => {
    storageService.uploadPrivateFile.mockImplementation(async () => {
      throw new InternalServerErrorException('Unable to store uploaded image.');
    });

    await expect(
      service.uploadApplicationDocuments(
        application.id,
        [pngFile()],
        applicant as any,
      ),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(documents).toHaveLength(0);
  });
});
