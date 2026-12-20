import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGigFlags1760635300000 implements MigrationInterface {
  name = 'AddGigFlags1760635300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "student_gigs"
        ADD COLUMN IF NOT EXISTS "isHidden" boolean NOT NULL DEFAULT false
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "gig_flags" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "gigId" uuid NOT NULL,
        "flaggedById" uuid NOT NULL,
        "reasonCategory" character varying NOT NULL,
        "details" text,
        "status" character varying NOT NULL DEFAULT 'pending_review',
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "reviewedAt" TIMESTAMPTZ,
        "reviewedById" uuid,
        "adminAction" character varying,
        CONSTRAINT "PK_gig_flags_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_gig_flags_gig" FOREIGN KEY ("gigId")
          REFERENCES "student_gigs"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_gig_flags_reporter" FOREIGN KEY ("flaggedById")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_gig_flags_active_reporter"
      ON "gig_flags" ("gigId", "flaggedById")
      WHERE "status" IN ('pending_review', 'under_review')
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_gig_flags_createdAt"
      ON "gig_flags" ("createdAt")
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "gig_flag_admin_audit" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "flagId" uuid NOT NULL,
        "adminId" uuid NOT NULL,
        "action" character varying NOT NULL,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_gig_flag_admin_audit_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_gig_flag_admin_audit_flag" FOREIGN KEY ("flagId")
          REFERENCES "gig_flags"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_gig_flag_admin_audit_flag_createdAt"
      ON "gig_flag_admin_audit" ("flagId", "createdAt")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_gig_flag_admin_audit_flag_createdAt"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "gig_flag_admin_audit"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_gig_flags_createdAt"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_gig_flags_active_reporter"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "gig_flags"`);
    await queryRunner.query(`ALTER TABLE "student_gigs" DROP COLUMN IF EXISTS "isHidden"`);
  }
}
