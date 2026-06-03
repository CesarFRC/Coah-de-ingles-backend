import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from './users/users.module';
import { ChatModule } from './chat/chat.module';
import { AiModule } from './ai/ai.module';

@Module({
  imports: [
    // 1. Cargamos las variables del archivo .env
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    // 2. Conectamos TypeORM a PostgreSQL usando esas variables
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('DB_HOST'),
        port: configService.get<number>('DB_PORT'),
        username: configService.get<string>('DB_USER'),
        password: configService.get<string>('DB_PASSWORD'),
        database: configService.get<string>('DB_NAME'),
        autoLoadEntities: true, // Carga las entidades automáticamente
        synchronize: true, // Crea las tablas en la BD (Solo usar en desarrollo)
      }),
    }),
    // 3. Tus módulos independientes
    UsersModule,
    ChatModule,
    AiModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}