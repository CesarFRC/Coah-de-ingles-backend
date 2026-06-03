import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Groq from 'groq-sdk';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

@Injectable()
export class AiService {
  private groq: Groq;

  constructor(private configService: ConfigService) {
    // Mejor práctica: Usar ConfigService en lugar de process.env directo
    this.groq = new Groq({
      apiKey: this.configService.get<string>('GROQ_API_KEY') || 'dummy_api_key',
    });
  }

  async transcribirAudio(audioFile: any): Promise<string> {
    try {
      let fileToUpload: any;

      // Tu lógica intacta: Manejo súper rápido en memoria RAM
      if (audioFile && audioFile.buffer) {
        fileToUpload = await Groq.toFile(
          audioFile.buffer,
          audioFile.originalname || 'audio.wav',
        );
      } else if (Buffer.isBuffer(audioFile)) {
        fileToUpload = await Groq.toFile(audioFile, 'audio.wav');
      } else {
        fileToUpload = audioFile;
      }

      const response = await this.groq.audio.transcriptions.create({
        file: fileToUpload,
        model: 'whisper-large-v3',
      });

      return response.text;
    } catch (error) {
      console.error('Error en Whisper:', error);
      throw new InternalServerErrorException('Fallo al transcribir el audio del usuario');
    }
  }

  async generarRespuesta(historial: any[]): Promise<string> {
    try {
      // Tu mapeo salvavidas
      const messages = historial.map((msg) => ({
        role: msg.role || msg.rol,
        content: msg.content || msg.contenido,
      }));

      const response = await this.groq.chat.completions.create({
        model: 'llama-3.3-70b-versatile',
        messages: messages,
        temperature: 0.7,
        max_tokens: 300, 
      });

      return response.choices[0]?.message?.content || '';
    } catch (error) {
      console.error('Error en Llama 3:', error);
      throw new InternalServerErrorException('Fallo al pensar la respuesta');
    }
  }

  async textoAVoz(texto: string, modoAhorro: boolean = false): Promise<Buffer> {
    try {
      const tts = new MsEdgeTTS();
      // Usar voz masculina de inglés americano para 'Alex'
      await tts.setMetadata('en-US-GuyNeural', OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      
      const { audioStream } = tts.toStream(texto);
      const chunks: Buffer[] = [];
      
      return new Promise<Buffer>((resolve, reject) => {
        audioStream.on('data', (chunk) => {
          chunks.push(chunk as Buffer);
        });
        audioStream.on('end', () => {
          resolve(Buffer.concat(chunks));
        });
        audioStream.on('error', (err) => {
          reject(err);
        });
      });
    } catch (error) {
      console.warn('Error en Edge TTS, aplicando fallback a Google Translate TTS:', error);
      try {
        const googleTtsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=en&client=tw-ob&q=${encodeURIComponent(texto)}`;
        const response = await fetch(googleTtsUrl);
        if (!response.ok) {
          throw new Error(`Google TTS returned status: ${response.status}`);
        }
        const arrayBuffer = await response.arrayBuffer();
        return Buffer.from(arrayBuffer);
      } catch (fallbackError) {
        console.error('Error en fallback de Google TTS:', fallbackError);
        throw new InternalServerErrorException('Fallo al generar audio de voz en Edge y Google TTS.');
      }
    }
  }
}