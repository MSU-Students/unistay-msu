import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddApplicationDocuments1798030000000 implements MigrationInterface {
  name = 'AddApplicationDocuments1798030000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "application_documents" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "filename" character varying NOT NULL,
        "mimeType" character varying NOT NULL,
        "fileSize" integer NOT NULL,
        "fileReference" character varying NOT NULL,
        "uploadedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "applicationId" uuid NOT NULL,
        CONSTRAINT "PK_application_documents_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_application_documents_application"
          FOREIGN KEY ("applicationId") REFERENCES "applications"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_application_documents_applicationId"
      ON "application_documents" ("applicationId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_application_documents_applicationId"`);
    await queryRunner.query(`DROP TABLE "application_documents"`);
  }
}
