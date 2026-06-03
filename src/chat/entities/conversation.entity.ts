import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, OneToMany } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Message } from './message.entity';

@Entity('conversations')
export class Conversation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  modo_practica!: string;

  @Column({ default: 'activa' })
  estado!: string;

  @CreateDateColumn()
  created_at!: Date;

  // Muchas conversaciones pertenecen a un solo usuario (Relación N a 1)
  @ManyToOne(() => User, (user) => user.conversations)
  user!: User;

  // Una conversación tiene muchos mensajes (Relación 1 a N)
  @OneToMany(() => Message, (message) => message.conversation)
  messages!: Message[];
}