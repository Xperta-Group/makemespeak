import { Injectable, signal } from '@angular/core';

/**
 * Gravação pelo microfone.
 *
 * O som é capturado em bruto (amostras PCM) diretamente do microfone com a
 * Web Audio API — sem MediaRecorder e sem ficheiros comprimidos (WebM/Opus),
 * porque alguns navegadores não conseguem voltar a ler o que eles próprios
 * gravam. No fim, as amostras são convertidas para WAV mono a 16 kHz (o formato
 * do motor de avaliação) e enviadas. O áudio nunca é guardado (SRS).
 */
export class RecorderError extends Error {
  constructor(
    readonly code: 'MIC_PERMISSION' | 'NO_MIC_SUPPORT' | 'NO_SPEECH' | 'BAD_AUDIO',
    readonly detail = '',
  ) {
    super(code);
  }
}

const TARGET_RATE = 16000;
const BARS = 24;
/** Segundos de silêncio depois de falar até a gravação parar sozinha. */
const SILENCE_TO_STOP = 1.2;

@Injectable({ providedIn: 'root' })
export class Recorder {
  /** Níveis do microfone (0–1) para desenhar a onda enquanto se grava. */
  readonly levels = signal<number[]>(new Array(BARS).fill(0));
  readonly recording = signal(false);
  /** Fica true quando a pessoa já falou e depois ficou em silêncio: a gravação pode parar sozinha. */
  readonly finishedSpeaking = signal(false);

  private stream?: MediaStream;
  private ctx?: AudioContext;
  private source?: MediaStreamAudioSourceNode;
  private processor?: ScriptProcessorNode;
  private chunks: Float32Array[] = [];

  async start(): Promise<void> {
    const AudioCtx = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!navigator.mediaDevices?.getUserMedia || !AudioCtx) {
      throw new RecorderError('NO_MIC_SUPPORT', 'sem getUserMedia ou Web Audio');
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch (e) {
      throw new RecorderError('MIC_PERMISSION', e instanceof Error ? e.name : '');
    }

    this.chunks = [];
    this.finishedSpeaking.set(false);
    this.ctx = new AudioCtx() as AudioContext;
    await this.ctx.resume();
    this.source = this.ctx.createMediaStreamSource(this.stream);
    // ScriptProcessor está marcado como antigo, mas funciona em todos os navegadores
    // (incluindo Safari) e não precisa de ficheiros à parte como o AudioWorklet.
    this.processor = this.ctx.createScriptProcessor(4096, 1, 1);
    // Deteção do fim da fala: mede o ruído de fundo no início e, depois de a pessoa falar,
    // conta quanto tempo está em silêncio. Assim não é preciso carregar em "parar" e o áudio
    // enviado é mais curto (a avaliação fica mais rápida).
    const rate = this.ctx.sampleRate;
    let elapsed = 0, floor = 0, floorFrames = 0, spoke = 0, silence = 0;
    this.processor.onaudioprocess = (e) => {
      const input = e.inputBuffer.getChannelData(0);
      this.chunks.push(new Float32Array(input));
      let sum = 0;
      for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
      const rms = Math.sqrt(sum / input.length);
      const level = Math.min(1, rms * 6);
      this.levels.update((l) => [...l.slice(1), level]);

      const dt = input.length / rate;
      elapsed += dt;
      if (elapsed < 0.3) { floor += rms; floorFrames++; return; } // primeiros 0,3 s: ruído de fundo
      const thr = Math.max(0.02, (floor / Math.max(1, floorFrames)) * 3);
      if (rms > thr) { spoke += dt; silence = 0; } else if (spoke > 0) silence += dt;
      if (spoke >= 0.15 && silence >= SILENCE_TO_STOP) this.finishedSpeaking.set(true);
    };
    this.source.connect(this.processor);
    this.processor.connect(this.ctx.destination); // necessário para o processador correr (sai silêncio)
    this.recording.set(true);
  }

  /** Para a gravação e devolve o WAV mono a 16 kHz. */
  async stop(): Promise<Blob> {
    if (!this.ctx) throw new RecorderError('NO_SPEECH', 'a gravação não chegou a começar');
    const rate = this.ctx.sampleRate;
    const chunks = this.chunks;
    this.cleanup();

    const total = chunks.reduce((n, c) => n + c.length, 0);
    if (total === 0) throw new RecorderError('NO_SPEECH', 'o microfone não enviou som (0 amostras)');
    const pcm = new Float32Array(total);
    let offset = 0;
    for (const c of chunks) {
      pcm.set(c, offset);
      offset += c.length;
    }
    return encodeWav(resample(pcm, rate, TARGET_RATE), TARGET_RATE);
  }

  cancel(): void {
    this.cleanup();
  }

  private cleanup(): void {
    if (this.processor) this.processor.onaudioprocess = null;
    this.processor?.disconnect();
    this.source?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close().catch(() => undefined);
    this.processor = this.source = this.stream = this.ctx = undefined;
    this.chunks = [];
    this.recording.set(false);
    this.finishedSpeaking.set(false);
    this.levels.set(new Array(BARS).fill(0));
  }
}

/** Reduz a taxa de amostragem (ex.: 48 000 → 16 000) fazendo a média de cada bloco. */
function resample(input: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return input;
  const ratio = from / to;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    out[i] = sum / Math.max(1, end - start);
  }
  return out;
}

/** WAV PCM de 16 bits, mono. */
function encodeWav(pcm: Float32Array, rate: number): Blob {
  const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true);
  out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  str(36, 'data'); out.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    out.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([out], { type: 'audio/wav' });
}
