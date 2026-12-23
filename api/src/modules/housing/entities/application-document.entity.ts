import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Application } from './application.entity';

@Entity('application_documents')
export class ApplicationDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Application, { onDelete: 'CASCADE' })
  application: Application;

  @Column()
  filename: string;

  @Column()
  mimeType: string;

  @Column({ type: 'integer' })
  fileSize: number;

  @Column()
  fileReference: string;

  @CreateDateColumn()
  uploadedAt: Date;
}
