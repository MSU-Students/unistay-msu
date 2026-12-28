import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDisputeManagement1760635300000 implements MigrationInterface {
  name = 'AddDisputeManagement1760635300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "disputes_status_enum" AS ENUM ('open', 'assigned', 'completed', 'cancelled');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;

      CREATE TABLE IF NOT EXISTS "disputes" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "title" character varying NOT NULL,
        "description" text NOT NULL,
        "category" character varying NOT NULL DEFAULT 'General',
        "locationNote" character varying,
        "status" "disputes_status_enum" NOT NULL DEFAULT 'open',
        "statusHistory" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "postedById" uuid,
        "assignedToId" uuid,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_disputes" PRIMARY KEY ("id")
      );

      ALTER TABLE "disputes"
        ADD COLUMN IF NOT EXISTS "statusHistory" jsonb NOT NULL DEFAULT '[]'::jsonb,
        ADD COLUMN IF NOT EXISTS "postedById" uuid,
        ADD COLUMN IF NOT EXISTS "assignedToId" uuid;

      DO $$ BEGIN
        ALTER TABLE "disputes"
          ADD CONSTRAINT "FK_disputes_postedBy"
          FOREIGN KEY ("postedById") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;

      DO $$ BEGIN
        ALTER TABLE "disputes"
          ADD CONSTRAINT "FK_disputes_assignedTo"
          FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS "disputes";
      DROP TYPE IF EXISTS "disputes_status_enum";
    `);
  }
}
