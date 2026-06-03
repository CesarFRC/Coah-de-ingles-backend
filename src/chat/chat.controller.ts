import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFile,
  Body,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ChatService } from './chat.service';

@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('talk')
  @UseInterceptors(FileInterceptor('audio'))
  async talk(
    @UploadedFile() file: Express.Multer.File,
    @Body('userId') userId: string,
    @Body('modoPractica') modoPractica?: string,
  ) {
    if (!file) {
      throw new BadRequestException('No audio file provided');
    }

    if (!userId) {
      throw new BadRequestException('userId (firebase_uid) is required');
    }

    const result = await this.chatService.procesarMensajeVoz(
      file,
      userId,
      modoPractica || 'libre',
    );

    return {
      success: result.success,
      userText: result.userText,
      aiText: result.aiText,
      mensajeEspanol: result.mensajeEspanol,
      fraseIngles: result.fraseIngles,
      audioBase64: result.audioBuffer.toString('base64'),
      hp: result.energia,
      xp: result.xp,
    };
  }
}


