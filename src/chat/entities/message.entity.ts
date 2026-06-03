import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne } from 'typeorm';
import { Conversation } from './conversation.entity';

@Entity('messages')
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // Puede ser 'user', 'assistant' o 'system'
  @Column()
  rol!: string; 

  @Column('text')
  contenido!: string;

  @CreateDateColumn()
  created_at!: Date;

  // Muchos mensajes pertenecen a una sola conversación (Relación N a 1)
  @ManyToOne(() => Conversation, (conversation) => conversation.messages)
  conversation!: Conversation;
}