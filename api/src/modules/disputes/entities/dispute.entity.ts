import { User } from "@/modules/users/entities/user.entity";
import { PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn, UpdateDateColumn } from "typeorm";

export enum DisputeStatus {
  OPEN = 'open',
  ASSIGNED = 'assigned',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export class Dispute {

  @PrimaryGeneratedColumn('uuid')
  id: string;

    @Column()
  title: string;

    @Column({ type: 'text' })
  description: string;

    @Column({ default: 'General' })
  category: string; // 'Laundry Service' | 'Delivery' | 'Tutoring' | 'Cleaning'

    @Column({ nullable: true })
  locationNote?: string;

    @Column({
    type: 'enum',
    enum: DisputeStatus,
    default: DisputeStatus.OPEN,
  })
  status: DisputeStatus;

  @ManyToOne(() => User, { eager: true })
  postedBy: User;

  @ManyToOne(() => User, { nullable: true, eager: true })
  assignedTo?: User;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

}