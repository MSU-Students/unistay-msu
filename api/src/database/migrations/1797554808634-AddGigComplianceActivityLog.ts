import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableColumn,
  TableForeignKey,
} from 'typeorm';

export class AddGigComplianceActivityLog1797554808634 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'student_gigs',
      new TableColumn({
        name: 'isFlagged',
        type: 'boolean',
        isNullable: false,
        default: false,
      }),
    );

    await queryRunner.addColumn(
      'student_gigs',
      new TableColumn({
        name: 'disputeStatus',
        type: 'enum',
        enum: ['none', 'open', 'resolved'],
        isNullable: false,
        default: "'none'",
      }),
    );

    await queryRunner.addColumn(
      'student_gigs',
      new TableColumn({
        name: 'firstDisputedAt',
        type: 'timestamp',
        isNullable: true,
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'gig_activity_logs',
        columns: [
          new TableColumn({
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'uuid',
          }),
          new TableColumn({
            name: 'adminId',
            type: 'uuid',
            isNullable: false,
          }),
          new TableColumn({
            name: 'gigId',
            type: 'uuid',
            isNullable: false,
          }),
          new TableColumn({
            name: 'action',
            type: 'enum',
            enum: [
              'GIG_FLAGGED',
              'GIG_UNFLAGGED',
              'DISPUTE_OPENED',
              'DISPUTE_RESOLVED',
            ],
            isNullable: false,
          }),
          new TableColumn({
            name: 'details',
            type: 'jsonb',
            isNullable: true,
          }),
          new TableColumn({
            name: 'createdAt',
            type: 'timestamp',
            isNullable: false,
            default: 'now()',
          }),
        ],
        foreignKeys: [
          new TableForeignKey({
            columnNames: ['adminId'],
            referencedTableName: 'users',
            referencedColumnNames: ['id'],
            onDelete: 'RESTRICT',
          }),
          new TableForeignKey({
            columnNames: ['gigId'],
            referencedTableName: 'student_gigs',
            referencedColumnNames: ['id'],
            onDelete: 'RESTRICT',
          }),
        ],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('gig_activity_logs');
    await queryRunner.query(
      'DROP TYPE "public"."gig_activity_logs_action_enum"',
    );
    await queryRunner.dropColumn('student_gigs', 'firstDisputedAt');
    await queryRunner.dropColumn('student_gigs', 'disputeStatus');
    await queryRunner.dropColumn('student_gigs', 'isFlagged');
  }
}
