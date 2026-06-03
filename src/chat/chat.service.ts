import { Injectable, InternalServerErrorException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { Conversation } from './entities/conversation.entity';
import { Message } from './entities/message.entity';
import { AiService } from '../ai/ai.service';

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Conversation)
    private readonly conversationRepository: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
    private readonly aiService: AiService,
  ) {}

  async procesarMensajeVoz(
    file: Express.Multer.File,
    firebaseUid: string,
    modoPractica: string = 'libre',
  ): Promise<{
    success: boolean;
    userText: string;
    aiText: string;
    mensajeEspanol: string;
    fraseIngles: string;
    audioBuffer: Buffer;
    energia: number;
    xp: number;
  }> {
    try {
      // 1. Buscar o Crear Usuario
      let user = await this.userRepository.findOne({
        where: { firebase_uid: firebaseUid },
      });

      if (!user) {
        user = this.userRepository.create({
          firebase_uid: firebaseUid,
          email: `${firebaseUid}@example.com`,
          energia_actual: 50,
          nivel_actual: 1,
          xp_total: 0,
        });
        user = await this.userRepository.save(user);
      }

      // Validación de energía
      if (user.energia_actual <= 0) {
        throw new ForbiddenException('No tienes suficiente energía. Ve un anuncio para recargar.');
      }

      // 2. Buscar o Crear Conversación
      let conversation = await this.conversationRepository.findOne({
        where: {
          user: { id: user.id },
          estado: 'activa',
          modo_practica: modoPractica,
        },
      });

      if (!conversation) {
        conversation = this.conversationRepository.create({
          user,
          estado: 'activa',
          modo_practica: modoPractica,
        });
        conversation = await this.conversationRepository.save(conversation);
      }

      // 3. Cargar Historial: últimos 10 mensajes ordenados por fecha ascendente
      const messagesBD = await this.messageRepository.find({
        where: { conversation: { id: conversation.id } },
        order: { created_at: 'DESC' },
        take: 10,
      });
      messagesBD.reverse();

      // 4. Mapear para la IA con el System Prompt que exige respuesta en JSON estricto
      const alexSystemPrompt = 
        'Eres Alex, un coach de inglés amable y paciente. Tu objetivo es ayudar al usuario a mejorar su inglés. ' +
        'Corrige amablemente sus errores en español y hazle preguntas sencillas en inglés para mantener la conversación fluida. ' +
        'DEBES responder obligatoriamente y únicamente con un objeto JSON en el siguiente formato estricto, sin ningún otro texto adicional, explicaciones ni bloques de código markdown: ' +
        '{ "mensajeEspanol": "explicación o traducción amable de corrección aquí en español", "fraseIngles": "solo la frase exacta en inglés a practicar y repetir" }';

      const groqHistory = [
        { role: 'system', content: alexSystemPrompt },
        ...messagesBD.map((msg) => ({
          role: msg.rol === 'assistant' ? 'assistant' : 'user',
          content: msg.contenido,
        })),
      ];

      // 5. Transcribir el audio del usuario con Whisper
      const transcription = await this.aiService.transcribirAudio(file);

      // Limpiar para validar alucinaciones y longitud
      const cleanTranscription = transcription.trim().toLowerCase().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, '');

      // Lista negra de alucinaciones típicas de Whisper ante silencio/ruido
      const blacklist = ['thank you', 'you', 'gracias', 'subtitles', 'amara', ''];

      if (cleanTranscription.length < 2 || blacklist.includes(cleanTranscription)) {
        return {
          success: false,
          userText: '',
          aiText: JSON.stringify({
            mensajeEspanol: 'No pude escucharte con claridad. ¿Podrías mantener presionado el botón y repetirlo?',
            fraseIngles: '',
          }),
          mensajeEspanol: 'No pude escucharte con claridad. ¿Podrías mantener presionado el botón y repetirlo?',
          fraseIngles: '',
          audioBuffer: Buffer.alloc(0),
          energia: user.energia_actual,
          xp: user.xp_total,
        };
      }

      // Agregar transcripción al historial en memoria para mandar a Llama
      groqHistory.push({
        role: 'user',
        content: transcription,
      });

      // Generar respuesta de Alex (se espera formato JSON estricto)
      const alexResponse = await this.aiService.generarRespuesta(groqHistory);

      // Parsear de forma robusta la respuesta JSON de Llama 3
      let mensajeEspanol = '';
      let fraseIngles = '';

      try {
        let cleanResponse = alexResponse.trim();
        if (cleanResponse.startsWith('```')) {
          cleanResponse = cleanResponse.replace(/^```json\s*/, '').replace(/```$/, '').trim();
        }
        const parsed = JSON.parse(cleanResponse);
        mensajeEspanol = parsed.mensajeEspanol || '';
        fraseIngles = parsed.fraseIngles || '';
      } catch (e) {
        console.warn('Fallo al parsear JSON de Llama 3, aplicando fallback:', e);
        mensajeEspanol = alexResponse;
        fraseIngles = '';
      }

      // 6. Guardar los mensajes en la base de datos (INSERT)
      const userMessage = this.messageRepository.create({
        conversation,
        rol: 'user',
        contenido: transcription,
      });
      await this.messageRepository.save(userMessage);

      const alexMessage = this.messageRepository.create({
        conversation,
        rol: 'assistant',
        contenido: alexResponse,
      });
      await this.messageRepository.save(alexMessage);

      // 7. Generar el buffer de audio llamando a Edge TTS usando SOLAMENTE la frase en inglés
      // (En caso de que fraseIngles esté vacía por fallo de parseo, se envía mensajeEspanol como fallback)
      const textToVoice = fraseIngles.trim() || mensajeEspanol.trim();
      const audioBuffer = await this.aiService.textoAVoz(textToVoice, false);

      // 8. Actualizar energía y XP del usuario
      user.energia_actual -= 1;
      user.xp_total += 10;
      await this.userRepository.save(user);

      return {
        success: true,
        userText: transcription,
        aiText: alexResponse,
        mensajeEspanol,
        fraseIngles,
        audioBuffer,
        energia: user.energia_actual,
        xp: user.xp_total,
      };
    } catch (error) {
      console.error('Error al procesar el mensaje de voz:', error);
      if (
        error instanceof NotFoundException ||
        error instanceof InternalServerErrorException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }
      const errMsg = error instanceof Error ? error.message : String(error);
      throw new InternalServerErrorException(`Error interno en el chat: ${errMsg}`);
    }
  }
}
