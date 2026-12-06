/**
 * Os sons do português europeu: traços articulatórios, palavra-exemplo e
 * explicação de como se produzem. É daqui que saem os diagramas da boca
 * (shared/mouth.ts), as dicas do ecrã de resultado e o ecrã IPA.
 *
 * Os traços seguem a tabela do IPA:
 *  - vogais: altura (fechada → aberta), anterior/central/posterior, arredondada, nasal
 *  - consoantes: ponto de articulação, modo (oclusiva, fricativa…), vozeada
 */

export type Height = 'close' | 'close-mid' | 'mid' | 'open-mid' | 'open';
export type Backness = 'front' | 'central' | 'back';
export type Place =
  | 'bilabial' | 'labiodental' | 'alveolar' | 'postalveolar' | 'palatal' | 'velar' | 'uvular';
export type Manner = 'stop' | 'fricative' | 'nasal' | 'lateral' | 'tap' | 'approximant';

export interface VowelFeatures {
  kind: 'vowel';
  height: Height;
  backness: Backness;
  rounded: boolean;
  nasal: boolean;
  glide?: boolean; // semivogal
}

export interface ConsonantFeatures {
  kind: 'consonant';
  place: Place;
  manner: Manner;
  voiced: boolean;
}

export type Features = VowelFeatures | ConsonantFeatures;

export interface SoundInfo {
  symbol: string;
  slug: string;        // nome do ficheiro da gravação do som isolado: public/sons/<slug>.mp3
  name: string;        // nome simples, para crianças
  example: string;     // palavra-exemplo
  letters: string;     // letra(s) que o representam no exemplo
  howTo: string;       // como se produz (usado nas dicas)
  features: Features;
}

const V = (height: Height, backness: Backness, rounded: boolean, nasal = false, glide = false): VowelFeatures =>
  ({ kind: 'vowel', height, backness, rounded, nasal, glide });
const C = (place: Place, manner: Manner, voiced: boolean): ConsonantFeatures =>
  ({ kind: 'consonant', place, manner, voiced });

export const SOUNDS: SoundInfo[] = [
  // ---- vogais orais
  { symbol: 'a', slug: 'a-aberto', name: 'a aberto', example: 'pá', letters: 'á', features: V('open', 'central', false),
    howTo: 'Abre bem a boca e deixa a língua em baixo, relaxada.' },
  { symbol: 'ɐ', slug: 'a-fechado', name: 'a fechado', example: 'cama', letters: 'a', features: V('mid', 'central', false),
    howTo: 'Abre pouco a boca e deixa a língua a meio, sem esforço — é um “a” curto e fechado.' },
  { symbol: 'ɛ', slug: 'e-aberto', name: 'é aberto', example: 'pé', letters: 'é', features: V('open-mid', 'front', false),
    howTo: 'Boca meio aberta, lábios esticados e língua à frente, a meia altura.' },
  { symbol: 'e', slug: 'e-fechado', name: 'ê fechado', example: 'dedo', letters: 'e', features: V('close-mid', 'front', false),
    howTo: 'Boca quase fechada, lábios esticados e língua à frente, mais alta do que no “é”.' },
  { symbol: 'ɨ', slug: 'e-mudo', name: 'e mudo', example: 'pente', letters: 'e', features: V('close', 'central', false),
    howTo: 'Quase não abras a boca: é um “e” muito curto e fraco, como no fim de “pente”.' },
  { symbol: 'i', slug: 'i', name: 'i', example: 'vi', letters: 'i', features: V('close', 'front', false),
    howTo: 'Estica os lábios como num sorriso e sobe a frente da língua, quase a tocar no céu da boca.' },
  { symbol: 'ɔ', slug: 'o-aberto', name: 'ó aberto', example: 'avó', letters: 'ó', features: V('open-mid', 'back', true),
    howTo: 'Arredonda os lábios, abre a boca e puxa a língua para trás.' },
  { symbol: 'o', slug: 'o-fechado', name: 'ô fechado', example: 'ovo', letters: 'o', features: V('close-mid', 'back', true),
    howTo: 'Lábios redondos e mais fechados do que no “ó”, língua atrás e mais alta.' },
  { symbol: 'u', slug: 'u', name: 'u', example: 'uva', letters: 'u', features: V('close', 'back', true),
    howTo: 'Faz um biquinho com os lábios e sobe a parte de trás da língua.' },

  // ---- vogais nasais
  { symbol: 'ɐ̃', slug: 'a-nasal', name: 'ã nasal', example: 'lã', letters: 'ã', features: V('mid', 'central', false, true),
    howTo: 'Diz um “a” fechado e deixa o ar sair também pelo nariz.' },
  { symbol: 'ẽ', slug: 'e-nasal', name: 'en nasal', example: 'tempo', letters: 'em', features: V('close-mid', 'front', false, true),
    howTo: 'Diz um “ê” fechado e deixa o ar sair também pelo nariz. Não feches os lábios no fim.' },
  { symbol: 'ĩ', slug: 'i-nasal', name: 'in nasal', example: 'sim', letters: 'im', features: V('close', 'front', false, true),
    howTo: 'Diz um “i” e deixa o ar sair também pelo nariz. Não feches os lábios no fim.' },
  { symbol: 'õ', slug: 'o-nasal', name: 'on nasal', example: 'bom', letters: 'om', features: V('close-mid', 'back', true, true),
    howTo: 'Diz um “ô” com os lábios redondos e deixa o ar sair também pelo nariz.' },
  { symbol: 'ũ', slug: 'u-nasal', name: 'un nasal', example: 'um', letters: 'um', features: V('close', 'back', true, true),
    howTo: 'Diz um “u” com biquinho e deixa o ar sair também pelo nariz.' },

  // ---- semivogais
  { symbol: 'j', slug: 'semivogal-i', name: 'i semivogal', example: 'pai', letters: 'i', features: V('close', 'front', false, false, true),
    howTo: 'Um “i” muito rápido, colado à vogal anterior: a língua sobe à frente e desce logo.' },
  { symbol: 'w', slug: 'semivogal-u', name: 'u semivogal', example: 'mau', letters: 'u', features: V('close', 'back', true, false, true),
    howTo: 'Um “u” muito rápido, colado à vogal anterior: fazes biquinho e largas logo.' },

  // ---- oclusivas
  { symbol: 'p', slug: 'p', name: 'p', example: 'pato', letters: 'p', features: C('bilabial', 'stop', false),
    howTo: 'Fecha os lábios, junta ar e abre-os de repente, sem usar a voz.' },
  { symbol: 'b', slug: 'b', name: 'b', example: 'bola', letters: 'b', features: C('bilabial', 'stop', true),
    howTo: 'Fecha os lábios e abre-os de repente, com a voz ligada (sente a garganta a vibrar).' },
  { symbol: 't', slug: 't', name: 't', example: 'teto', letters: 't', features: C('alveolar', 'stop', false),
    howTo: 'Encosta a ponta da língua atrás dos dentes de cima e solta de repente, sem voz.' },
  { symbol: 'd', slug: 'd', name: 'd', example: 'dado', letters: 'd', features: C('alveolar', 'stop', true),
    howTo: 'Encosta a ponta da língua atrás dos dentes de cima e solta, com a voz ligada.' },
  { symbol: 'k', slug: 'k', name: 'c / qu', example: 'casa', letters: 'c', features: C('velar', 'stop', false),
    howTo: 'Encosta a parte de trás da língua ao fundo do céu da boca e solta de repente, sem voz.' },
  { symbol: 'ɡ', slug: 'g', name: 'g', example: 'gato', letters: 'g', features: C('velar', 'stop', true),
    howTo: 'Encosta a parte de trás da língua ao fundo do céu da boca e solta, com a voz ligada.' },

  // ---- fricativas
  { symbol: 'f', slug: 'f', name: 'f', example: 'faca', letters: 'f', features: C('labiodental', 'fricative', false),
    howTo: 'Apoia os dentes de cima no lábio de baixo e sopra, sem voz.' },
  { symbol: 'v', slug: 'v', name: 'v', example: 'vaca', letters: 'v', features: C('labiodental', 'fricative', true),
    howTo: 'Apoia os dentes de cima no lábio de baixo e sopra com a voz ligada — sente os lábios a fazer cócegas.' },
  { symbol: 's', slug: 's', name: 's', example: 'sapo', letters: 's', features: C('alveolar', 'fricative', false),
    howTo: 'Aproxima a ponta da língua de trás dos dentes de cima, sem tocar, e sopra: “sss”.' },
  { symbol: 'z', slug: 'z', name: 'z', example: 'zebra', letters: 'z', features: C('alveolar', 'fricative', true),
    howTo: 'Como no “s”, mas com a voz ligada: “zzz”, como uma abelha.' },
  { symbol: 'ʃ', slug: 'ch', name: 'ch', example: 'chave', letters: 'ch', features: C('postalveolar', 'fricative', false),
    howTo: 'Arredonda um pouco os lábios, recua a língua um pouco atrás do “s” e sopra: “chhh”, como a pedir silêncio.' },
  { symbol: 'ʒ', slug: 'j', name: 'j', example: 'janela', letters: 'j', features: C('postalveolar', 'fricative', true),
    howTo: 'Como no “ch”, mas com a voz ligada: “jjj”.' },

  // ---- nasais, laterais e r
  { symbol: 'm', slug: 'm', name: 'm', example: 'mão', letters: 'm', features: C('bilabial', 'nasal', true),
    howTo: 'Fecha os lábios e deixa a voz sair pelo nariz: “mmm”.' },
  { symbol: 'n', slug: 'n', name: 'n', example: 'nariz', letters: 'n', features: C('alveolar', 'nasal', true),
    howTo: 'Encosta a ponta da língua atrás dos dentes de cima e deixa a voz sair pelo nariz.' },
  { symbol: 'ɲ', slug: 'nh', name: 'nh', example: 'vinho', letters: 'nh', features: C('palatal', 'nasal', true),
    howTo: 'Deixa a ponta da língua em baixo e encosta o meio da língua ao céu da boca, com o ar a sair pelo nariz.' },
  { symbol: 'l', slug: 'l', name: 'l', example: 'lua', letters: 'l', features: C('alveolar', 'lateral', true),
    howTo: 'Encosta a ponta da língua atrás dos dentes de cima e deixa o ar passar pelos lados da língua.' },
  { symbol: 'ʎ', slug: 'lh', name: 'lh', example: 'filho', letters: 'lh', features: C('palatal', 'lateral', true),
    howTo: 'Deixa a ponta da língua em baixo, encosta o meio da língua ao céu da boca e deixa o ar sair pelos lados.' },
  { symbol: 'ɾ', slug: 'r-fraco', name: 'r fraco', example: 'caro', letters: 'r', features: C('alveolar', 'tap', true),
    howTo: 'A ponta da língua dá um toque rápido atrás dos dentes de cima — só um toque.' },
  { symbol: 'ʁ', slug: 'r-forte', name: 'r forte', example: 'rato', letters: 'r', features: C('uvular', 'fricative', true),
    howTo: 'O “r” forte faz-se no fundo da boca: aproxima a parte de trás da língua do céu da boca, como ao gargarejar.' },
];

const BY_SYMBOL = new Map(SOUNDS.map((s) => [s.symbol.normalize('NFC'), s]));

/** Informação de um som. Aceita variantes de notação (ex.: g ↔ ɡ, r ↔ ʁ). */
export function soundInfo(symbol: string | null | undefined): SoundInfo | undefined {
  if (!symbol) return undefined;
  const s = symbol.normalize('NFC');
  const alias: Record<string, string> = {
    g: 'ɡ', ə: 'ɨ', r: 'ʁ', χ: 'ʁ', x: 'ʁ', ɹ: 'ɾ', 'ã': 'ɐ̃', 'w̃': 'w', 'j̃': 'j',
  };
  return BY_SYMBOL.get(s) ?? BY_SYMBOL.get((alias[s] ?? '').normalize('NFC'));
}

/** Descrição curta das posições, mostrada por baixo do diagrama. */
export function describe(f: Features): string[] {
  if (f.kind === 'vowel') {
    const h: Record<Height, string> = {
      close: 'Boca quase fechada', 'close-mid': 'Boca pouco aberta', mid: 'Boca meio aberta',
      'open-mid': 'Boca aberta', open: 'Boca bem aberta',
    };
    const b: Record<Backness, string> = { front: 'Língua à frente', central: 'Língua ao meio', back: 'Língua atrás' };
    return [
      h[f.height], b[f.backness],
      f.rounded ? 'Lábios arredondados' : f.backness === 'front' ? 'Lábios esticados' : 'Lábios relaxados',
      f.nasal ? 'Ar pela boca e pelo nariz' : 'Ar só pela boca',
    ];
  }
  const place: Record<Place, string> = {
    bilabial: 'Os dois lábios juntam-se',
    labiodental: 'Dentes de cima no lábio de baixo',
    alveolar: 'Ponta da língua atrás dos dentes de cima',
    postalveolar: 'Língua um pouco atrás dos dentes de cima',
    palatal: 'Meio da língua no céu da boca',
    velar: 'Parte de trás da língua no fundo do céu da boca',
    uvular: 'Parte de trás da língua junto à úvula',
  };
  const manner: Record<Manner, string> = {
    stop: 'Fecha e solta de repente', fricative: 'O ar passa a apertar (sopro)', nasal: 'O ar sai pelo nariz',
    lateral: 'O ar passa pelos lados da língua', tap: 'Um toque rápido', approximant: 'Sem apertar',
  };
  return [place[f.place], manner[f.manner], f.voiced ? 'Com voz (garganta vibra)' : 'Sem voz'];
}
