/**
 * Mensagens de erro da avaliação (ata 4): cada erro explica a causa e diz
 * concretamente como resolver. Os códigos vêm da API ou do gravador.
 */
export type AssessmentErrorCode =
  | 'TOO_NOISY' | 'NO_SPEECH' | 'MIC_PERMISSION' | 'NO_MIC_SUPPORT' | 'BAD_AUDIO'
  | 'TOO_LONG' | 'ENGINE_UNAVAILABLE' | 'NETWORK' | 'UNKNOWN';

export interface AssessmentErrorInfo { title: string; fix: string }

export const ASSESSMENT_ERRORS: Record<AssessmentErrorCode, AssessmentErrorInfo> = {
  TOO_NOISY: {
    title: 'Havia demasiado ruído na gravação.',
    fix: 'Certifica-te de que há pouco barulho à tua volta e fala perto do microfone.',
  },
  NO_SPEECH: {
    title: 'Não conseguimos ouvir a tua voz.',
    fix: 'Fala mais alto e perto do microfone. Toca em gravar, diz a palavra e só depois toca em parar.',
  },
  MIC_PERMISSION: {
    title: 'A app não tem acesso ao microfone.',
    fix: 'Toca no cadeado ao lado do endereço da página, permite o microfone e tenta de novo.',
  },
  NO_MIC_SUPPORT: {
    title: 'Este navegador não deixa gravar.',
    fix: 'Abre a app no Chrome, Edge ou Safari atualizados. No telemóvel, a página tem de estar em https.',
  },
  BAD_AUDIO: {
    title: 'A gravação chegou estragada.',
    fix: 'Tenta gravar outra vez. Se continuar, fecha e volta a abrir a app.',
  },
  TOO_LONG: {
    title: 'A gravação ficou demasiado longa.',
    fix: 'Toca em gravar e diz só a palavra ou a frase. A gravação para sozinha quando acaba o tempo.',
  },
  ENGINE_UNAVAILABLE: {
    title: 'O avaliador de pronúncia não está a funcionar.',
    fix: 'O servidor não consegue usar o motor de avaliação (Azure Speech ou wav2vec2). Avisa quem gere a app.',
  },
  NETWORK: {
    title: 'Não foi possível contactar o servidor.',
    fix: 'Verifica a tua ligação à internet e tenta de novo.',
  },
  UNKNOWN: {
    title: 'Não foi possível avaliar a pronúncia.',
    fix: 'Tenta de novo. Se o problema continuar, contacta o suporte.',
  },
};

export function errorInfo(code: string | null | undefined): AssessmentErrorInfo {
  return ASSESSMENT_ERRORS[(code as AssessmentErrorCode) ?? 'UNKNOWN'] ?? ASSESSMENT_ERRORS.UNKNOWN;
}
