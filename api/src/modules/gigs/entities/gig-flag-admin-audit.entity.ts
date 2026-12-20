import {
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Column,
} from 'typeorm';
import { GigFlag, GigFlagAdminAction } from './gig-flag.entity';

@Entity('gig_flag_admin_audit')
export class GigFlagAdminAudit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => GigFlag, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'flagId' })
  flag: GigFlag;

  @Column({ type: 'uuid' })
  adminId: string;

  @Column({ type: 'varchar' })
  action: GigFlagAdminAction;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
