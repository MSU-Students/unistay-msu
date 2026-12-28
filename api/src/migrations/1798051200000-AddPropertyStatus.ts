import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPropertyStatus1798051200000 implements MigrationInterface {
  name = 'AddPropertyStatus1798051200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "properties_status_enum" AS ENUM (
        'active',
        'pending_review',
        'inactive'
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "properties"
        ADD COLUMN "status" "properties_status_enum" NOT NULL DEFAULT 'pending_review'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "properties" DROP COLUMN "status"
    `);
    await queryRunner.query(`DROP TYPE "properties_status_enum"`);
  }
}
