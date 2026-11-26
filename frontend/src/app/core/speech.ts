import { API_URL } from './api';
import { SoundInfo } from './phonetics';

/**
 * Áudio de referência (SRS FR-30) — só em português de Portugal.
 *
 * - Palavras e frases: voz neural pt-PT gerada pela API (em cache). Se a API falhar,
 *   usa a voz do dispositivo, mas só se for pt-PT; senão não toca nada.
 * - Sons isolados (/ʃ/, /ʁ/…): uma voz sintética só lê texto e não consegue dizer
 *   um som sozinho, por isso usam-se gravações curtas em public/sons/<slug>.mp3
 *   (ver public/sons/LEIA-ME.txt). Sem gravação, toca só a palavra-exemplo.
 *   Na unidade 1 (speakSoundOnly) nunca há palavra: sem gravação, a voz diz o IPA.
 */
let current: HTMLAudioElement | null = null;
let token = 0; // cancela sequências antigas quando se carrega noutro botão

export function canSpeak(): boolean {
  return true;
}

/** Diz uma palavra ou frase com a voz portuguesa. */
export function speak(text: string, slow = false): void {
  const my = ++token;
  stopAll();
  playText(text, slow, my).catch(() => undefined);
}

/** Toca o som isolado (se houver gravação) e, a seguir, a palavra-exemplo. */
export async function speakSound(sound: SoundInfo): Promise<void> {
  const my = ++token;
  stopAll();
  const played = await playUrl(`/sons/${sound.slug}.mp3`, my).then(() => true, () => false);
  if (my !== token) return;
  if (played) await pause(450);
  if (my !== token) return;
  await playText(sound.example, true, my).catch(() => undefined);
}

/**
 * Toca só o som, sem palavra-exemplo (unidade 1): a gravação isolada, se existir;
 * senão a voz da API a dizer o IPA (SSML <phoneme>). Não usa a voz do dispositivo,
 * porque esta leria a letra ("â") em vez do som.
 */
export async function speakSoundOnly(text: string, ipa: string, sound?: SoundInfo): Promise<void> {
  const my = ++token;
  stopAll();
  if (sound && (await playUrl(`/sons/${sound.slug}.mp3`, my).then(() => true, () => false))) return;
  if (my !== token) return;
  const url = `${API_URL}/tts?text=${encodeURIComponent(text)}&ipa=${encodeURIComponent(ipa)}&slow=true`;
  await playUrl(url, my).catch(() => undefined);
}

function playText(text: string, slow: boolean, my: number): Promise<void> {
  const url = `${API_URL}/tts?text=${encodeURIComponent(text)}${slow ? '&slow=true' : ''}`;
  return playUrl(url, my).catch(() => (my === token ? speakWithDeviceVoice(text, slow) : undefined));
}

/** Toca um ficheiro de áudio e resolve quando acaba (rejeita se não existir). */
function playUrl(url: string, my: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (my !== token) return reject();
    const audio = new Audio(url);
    current = audio;
    audio.onended = () => resolve();
    audio.onerror = () => reject();
    audio.play().catch(reject);
  });
}

function stopAll(): void {
  if (current) {
    current.onended = current.onerror = null;
    current.pause();
    current = null;
  }
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}

function pause(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Último recurso: voz do dispositivo, mas só se for de português de Portugal. */
function speakWithDeviceVoice(text: string, slow: boolean): Promise<void> {
  if (typeof speechSynthesis === 'undefined') return Promise.resolve();
  const voice = speechSynthesis.getVoices().find((v) => v.lang?.replace('_', '-').toLowerCase() === 'pt-pt');
  if (!voice) return Promise.resolve(); // sem voz portuguesa: melhor ficar calado do que soar errado
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = 'pt-PT';
    u.rate = slow ? 0.7 : 0.9;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}
