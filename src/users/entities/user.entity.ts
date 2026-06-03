import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, OneToMany } from 'typeorm';
import { Conversation } from '../../chat/entities/conversation.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  firebase_uid!: string;

  @Column({ unique: true })
  email!: string;

  // Sistema de energía (corazones)
  @Column({ default: 50 })
  energia_actual!: number;

  // Sistema de niveles y XP
  @Column({ default: 1 })
  nivel_actual!: number;

  @Column({ default: 0 })
  xp_total!: number;

  @CreateDateColumn()
  created_at!: Date;

  // Un usuario puede tener muchas conversaciones (Relación 1 a N)
  @OneToMany(() => Conversation, (conversation) => conversation.user)
  conversations!: Conversation[];
}