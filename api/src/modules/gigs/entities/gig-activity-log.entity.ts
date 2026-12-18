import {
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Gig } from './gig.entity';

export enum GigActivityAction {
  GIG_FLAGGED = 'GIG_FLAGGED',
  GIG_UNFLAGGED = 'GIG_UNFLAGGED',
  DISPUTE_OPENED = 'DISPUTE_OPENED',
  DISPUTE_RESOLVED = 'DISPUTE_RESOLVED',
}

@Entity('gig_activity_logs')
export class GigActivityLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  admin: User;

  @ManyToOne(() => Gig, { nullable: false, onDelete: 'RESTRICT' })
  gig: Gig;

  @Column({
    type: 'enum',
    enum: GigActivityAction,
  })
  action: GigActivityAction;

  @Column({ type: 'jsonb', nullable: true })
  details?: Record<string, unknown>;

  @CreateDateColumn()
  createdAt: Date;
}
