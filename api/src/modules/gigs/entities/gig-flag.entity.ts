import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Gig } from './gig.entity';

export enum GigFlagReason {
  POLICY_VIOLATION = 'Policy Violation',
  SUSPICIOUS_SCAM = 'Suspicious / Scam',
  INAPPROPRIATE_CONTENT = 'Inappropriate Content',
  SAFETY_CONCERN = 'Safety Concern',
  SPAM_DUPLICATE = 'Spam / Duplicate',
  PRICING_FEE_ISSUE = 'Pricing / Fee Issue',
  OTHER = 'Other',
}

export enum GigFlagStatus {
  PENDING_REVIEW = 'pending_review',
  UNDER_REVIEW = 'under_review',
  DISMISSED = 'dismissed',
}

export enum GigFlagAdminAction {
  UNDER_REVIEW = 'under_review',
  DISMISS = 'dismiss',
  SUSPEND_GIG = 'suspend_gig',
}

@Entity('gig_flags')
@Index('IDX_gig_flags_active_reporter', ['gig', 'flaggedBy'], {
  unique: true,
  where: `"status" IN ('pending_review', 'under_review')`,
})
export class GigFlag {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Gig, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'gigId' })
  gig: Gig;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'flaggedById' })
  flaggedBy: User;

  @Column({ type: 'varchar' })
  reasonCategory: GigFlagReason;

  @Column({ type: 'text', nullable: true })
  details?: string;

  @Column({ type: 'varchar', default: GigFlagStatus.PENDING_REVIEW })
  status: GigFlagStatus;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt?: Date;

  @Column({ type: 'uuid', nullable: true })
  reviewedById?: string;

  @Column({ type: 'varchar', nullable: true })
  adminAction?: GigFlagAdminAction;
}
