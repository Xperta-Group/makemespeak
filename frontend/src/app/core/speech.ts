/**
 * Áudio de referência ("Ouvir"): usa a voz em português de Portugal do próprio
 * dispositivo (Web Speech API), por isso não é preciso gravar nem guardar ficheiros.
 */
let voice: SpeechSynthesisVoice | null = null;

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = typeof speechSynthesis !== 'undefined' ? speechSynthesis.getVoices() : [];
  return voices.find((v) => v.lang === 'pt-PT') ?? voices.find((v) => v.lang?.startsWith('pt-PT'))
    ?? voices.find((v) => v.lang?.startsWith('pt')) ?? null;
}

if (typeof speechSynthesis !== 'undefined') {
  speechSynthesis.onvoiceschanged = () => (voice = pickVoice());
}

export function canSpeak(): boolean {
  return typeof speechSynthesis !== 'undefined';
}

export function speak(text: string, slow = false): void {
  if (!canSpeak()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  voice ??= pickVoice();
  if (voice) u.voice = voice;
  u.lang = 'pt-PT';
  u.rate = slow ? 0.7 : 0.9;
  speechSynthesis.speak(u);
}
