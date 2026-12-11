import { EdgeTTS } from 'edge-tts-universal';
import { edgeTtsVoiceForLanguage } from '../../constants/ttsVoices';
import { EDGE_TTS_PROSODY_RATE } from '../../constants/ttsConfig';
import type { ITTSService, TTSOptions } from './types';

const MAX_CHARS = 4000;
/** Microsoft Edge TTS from cloud hosts often stalls — fail before gateway timeouts. */
const SYNTH_TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 2;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (v) => {
        clearTimeout(id);
        resolve(v);
      },
      (e) => {
        clearTimeout(id);
        reject(e);
      }
    );
  });
}

export class EdgeTTSService implements ITTSService {
  async synthesize(text: string, options?: TTSOptions): Promise<Buffer> {
    const trimmed = text.trim().slice(0, MAX_CHARS);
    if (!trimmed) {
      throw new Error('Text is required for TTS');
    }

    const voice =
      options?.voice ||
      edgeTtsVoiceForLanguage(options?.language ?? 'en-US', options?.persona);

    let lastError: unknown;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const tts = new EdgeTTS(trimmed, voice, {
          rate: options?.rate ?? EDGE_TTS_PROSODY_RATE,
        });
        const result = await withTimeout(tts.synthesize(), SYNTH_TIMEOUT_MS, 'Edge TTS');
        return Buffer.from(await result.audio.arrayBuffer());
      } catch (e) {
        lastError = e;
        console.warn(
          `[EdgeTTS] attempt ${attempt}/${MAX_ATTEMPTS} failed:`,
          e instanceof Error ? e.message : e
        );
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Edge TTS failed');
  }
}
