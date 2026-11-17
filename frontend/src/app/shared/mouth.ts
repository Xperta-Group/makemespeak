import { Component, computed, input } from '@angular/core';
import { Features, describe, soundInfo } from '../core/phonetics';

/*
 * Diagrama da boca em corte lateral (a pessoa olha para a esquerda).
 *
 * A imagem não é desenhada à mão para cada som: é calculada a partir dos
 * traços fonéticos de core/phonetics.ts. Assim cada som tem a sua própria
 * imagem e ela corresponde sempre ao som:
 *   - abertura da boca e posição da língua  ← altura e recuo da vogal / ponto de articulação
 *   - lábios                                ← arredondamento, bilabial, labiodental
 *   - véu do palato em baixo + seta no nariz ← sons nasais
 *   - ondas na garganta                     ← sons vozeados
 */

type Pt = [number, number];

interface Pose {
  jaw: number;                 // quanto o maxilar desce (px)
  tongue: [Pt, Pt, Pt, Pt];    // ponta, lâmina, dorso, parte de trás
  lips: 'spread' | 'neutral' | 'rounded' | 'closed' | 'labiodental';
  velumDown: boolean;
  voiced: boolean;
  contact?: Pt;                // onde se forma o aperto/contacto
  contactKind?: 'closure' | 'narrow';
  airMouth: boolean;
  bulge: number;               // quanto a superfície da língua é arredondada (0–1)
}

const ROOT: Pt = [150, 182];

function vowelPose(f: Extract<Features, { kind: 'vowel' }>): Pose {
  const jaw = { close: 2, 'close-mid': 6, mid: 9, 'open-mid': 13, open: 18 }[f.height];
  const dy = { close: 86, 'close-mid': 89, mid: 98, 'open-mid': 104, open: 113 }[f.height];
  let tongue: Pose['tongue'];
  if (f.backness === 'front') {
    tongue = [[62, 120 + jaw], [74, dy + 10], [92, dy], [132, dy + 26]];
  } else if (f.backness === 'central') {
    tongue = [[62, 122 + jaw], [80, dy + 12], [108, dy], [138, dy + 16]];
  } else {
    tongue = [[63, 124 + jaw], [86, dy + 22], [124, dy + 2], [146, dy + 8]];
  }
  return {
    jaw, tongue, velumDown: f.nasal, voiced: true, airMouth: true, bulge: f.height === 'close' ? 0.5 : 1,
    lips: f.rounded ? 'rounded' : f.height === 'close' && f.backness === 'front' ? 'spread' : 'neutral',
  };
}

function consonantPose(f: Extract<Features, { kind: 'consonant' }>): Pose {
  const nasal = f.manner === 'nasal';
  const closure = f.manner === 'stop' || nasal || f.manner === 'lateral' || f.manner === 'tap';
  const base: Pose = {
    jaw: 4, tongue: [[62, 124], [80, 112], [108, 104], [138, 118]],
    lips: 'neutral', velumDown: nasal, voiced: f.voiced, airMouth: !nasal,
    contactKind: closure ? 'closure' : 'narrow', bulge: 0.3,
  };
  switch (f.place) {
    case 'bilabial':
      return { ...base, jaw: 3, lips: 'closed', contact: [33, 96] };
    case 'labiodental':
      return { ...base, jaw: 3, lips: 'labiodental', contact: [47, 104] };
    case 'alveolar': {
      const gap = closure ? 0 : 4;
      return { ...base, jaw: 3, tongue: [[63, 93 + gap], [80, 99 + gap], [108, 100], [140, 112]], contact: [64, 91] };
    }
    case 'postalveolar':
      return { ...base, jaw: 3, lips: 'rounded', tongue: [[63, 106], [74, 92], [100, 96], [136, 114]], contact: [73, 87] };
    case 'palatal':
      return { ...base, jaw: 3, tongue: [[62, 121], [74, 100], [96, 78], [134, 108]], contact: [96, 72] };
    case 'velar':
      return { ...base, jaw: 5, tongue: [[62, 124], [86, 110], [118, 90], [142, 80]], contact: [140, 74] };
    case 'uvular':
      return { ...base, jaw: 6, tongue: [[62, 126], [86, 116], [122, 104], [150, 96]], contact: [156, 90] };
  }
}

/** Curva suave que passa por todos os pontos (Catmull-Rom → Bézier). */
function smooth(points: Pt[]): string {
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(i - 1, 0)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(i + 2, points.length - 1)];
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[1].toFixed(1)}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

function geometry(pose: Pose) {
  const j = pose.jaw;
  const [tip, blade, dorsum, back] = pose.tongue;

  // Língua: superfície arredondada (ponta → raiz) e parte de baixo (raiz → chão da boca → ponta).
  // Os pontos intermédios empurram a superfície para fora, para a língua ter a forma de uma cúpula.
  const mid = (a: Pt, b: Pt, dx: number, dy: number): Pt => [(a[0] + b[0]) / 2 + dx, (a[1] + b[1]) / 2 + dy];
  const k = pose.bulge;
  const surface = smooth([
    tip, blade, mid(blade, dorsum, -1, -6 * k), dorsum, mid(dorsum, back, 4 * k, -5 * k), back, mid(back, ROOT, 7, 0), ROOT,
  ]);
  const tongue = `${surface} C 136 188, 108 ${172 + j}, 86 ${160 + j} C 72 ${152 + j}, ${tip[0] - 6} ${tip[1] + 16}, ${tip[0]} ${tip[1]} Z`;

  // Caminho do ar pela boca: passa por cima da língua até sair entre os lábios
  const mouthY = pose.lips === 'labiodental' ? 103 : pose.lips === 'closed' ? 94 : (88 + 108 + j) / 2 - (pose.lips === 'rounded' ? 3 : 0);
  const air = smooth([
    [back[0] - 2, back[1] - 9], [dorsum[0], dorsum[1] - 7], [blade[0], blade[1] - 7],
    [Math.min(tip[0], 58), Math.min(tip[1] - 5, mouthY + 2)], [24, mouthY],
  ]);

  // Lábios
  let ulX = 31, llX = 32, llY = 108 + j, ulY = 88;
  if (pose.lips === 'rounded') { ulX = 25; llX = 26; llY = 100 + j * 0.6; ulY = 90; }
  if (pose.lips === 'spread') { ulX = 33; llX = 34; }
  if (pose.lips === 'closed') { llY = 97; ulY = 91; }
  const upperLip = `M 36 78 C 30 82, ${ulX} ${ulY - 4}, ${ulX} ${ulY} C ${ulX + 2} ${ulY + 5}, 40 ${ulY + 6}, 48 93 L 48 84 Z`;
  const lowerLip = pose.lips === 'labiodental'
    ? `M 48 112 C 44 112, 42 108, 44 103 C 46 100, 50 101, 52 105 L 52 112 Z`
    : `M 50 ${llY + 5} C 42 ${llY + 4}, ${llX} ${llY + 6}, ${llX} ${llY + 1} C ${llX} ${llY - 4}, 40 ${llY - 6}, 50 ${llY - 3} Z`;
  const lowerY = pose.lips === 'labiodental' ? 104 : llY;

  // Perfil da cara (testa → nariz → lábio de cima; lábio de baixo → queixo → pescoço)
  const faceTop = `M 44 0 C 44 14, 38 26, 28 40 L 20 50 C 20 56, 28 58, 36 58 C 35 66, 35 72, 36 78`;
  const faceBottom = `M ${llX + 2} ${lowerY + 6} C 32 ${lowerY + 14}, 38 ${122 + j}, 40 ${126 + j} C 32 ${140 + j}, 36 ${158 + j}, 62 ${164 + j} C 92 ${168 + j}, 112 ${176 + j}, 120 200`;

  // Dentes (os de baixo descem com o maxilar)
  const lowerTeeth = `M 50 ${pose.lips === 'labiodental' ? 108 : 110 + j} l 6 0 l 2 14 l -6 2 Z`;

  // Véu do palato: levantado (fecha o nariz) ou em baixo (ar pelo nariz)
  const velum = pose.velumDown
    ? `M 126 70 C 138 74, 146 86, 148 100`
    : `M 126 70 C 142 70, 158 74, 170 82`;

  return { tongue, upperLip, lowerLip, faceTop, faceBottom, lowerTeeth, velum, air };
}

@Component({
  selector: 'mms-mouth',
  template: `
    @if (data(); as d) {
      <figure [class.compact]="compact()">
        <svg viewBox="0 0 200 200" role="img" [attr.aria-label]="'Posição da boca para o som ' + symbol()">
          <!-- cavidade nasal e garganta -->
          <path class="cavity" d="M 34 58 C 70 62, 120 58, 168 62 L 172 82 C 160 76, 140 70, 126 70 C 100 66, 80 76, 66 86 L 48 84 L 36 78 Z" />
          <path class="cavity" d="M 172 60 C 180 80, 178 140, 176 200 L 132 200 C 136 190, 146 186, 150 182 Z" />
          <!-- palato duro (céu da boca) e alvéolos -->
          <path class="palate" d="M 54 90 C 58 86, 62 85, 66 86 C 74 84, 84 74, 100 68 C 110 65, 120 67, 126 70" />
          <path class="palate" [attr.d]="d.g.velum" />
          <!-- cara -->
          <path class="face" [attr.d]="d.g.faceTop" />
          <path class="face" [attr.d]="d.g.faceBottom" />
          <!-- dentes -->
          <path class="tooth" d="M 48 86 L 55 87 L 56 103 L 50 106 Z" />
          <path class="tooth" [attr.d]="d.g.lowerTeeth" />
          <!-- língua e lábios -->
          <path class="tongue" [attr.d]="d.g.tongue" />
          <path class="lip" [attr.d]="d.g.upperLip" />
          <path class="lip" [attr.d]="d.g.lowerLip" />

          <!-- ar pelo nariz -->
          @if (d.pose.velumDown) {
            <path class="air" d="M 150 66 C 120 60, 70 60, 30 56" marker-end="url(#mms-arrow)" />
          }
          <!-- ar pela boca -->
          @if (d.pose.airMouth && d.pose.contactKind !== 'closure') {
            <path class="air" [class.faint]="d.pose.velumDown" [attr.d]="d.g.air" marker-end="url(#mms-arrow)" />
          }
          <!-- ponto de contacto / aperto -->
          @if (d.pose.contact; as c) {
            <circle class="contact" [class.narrow]="d.pose.contactKind === 'narrow'" [attr.cx]="c[0]" [attr.cy]="c[1]" r="5" />
          }
          <!-- cordas vocais -->
          @if (d.pose.voiced) {
            <path class="voice" d="M 158 176 l 4 -4 l 4 8 l 4 -8 l 4 8 l 4 -4" />
          } @else {
            <path class="voice off" d="M 158 176 l 20 0" />
          }
          <defs>
            <marker id="mms-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" class="arrowhead" />
            </marker>
          </defs>
        </svg>
        @if (!compact()) {
          <figcaption>
            @for (line of d.caption; track line) { <span>{{ line }}</span> }
          </figcaption>
        }
      </figure>
    }
  `,
  styles: `
    figure { margin: 0; display: flex; gap: 12px; align-items: center; }
    svg { width: 132px; height: 132px; flex-shrink: 0; border-radius: 12px; background: var(--surface-2); }
    .compact svg { width: 100%; height: auto; }
    figcaption { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; color: var(--text-muted); }
    figcaption span::before { content: '• '; }
    .cavity { fill: var(--surface); stroke: none; }
    .face { fill: none; stroke: var(--text-muted); stroke-width: 2; stroke-linecap: round; }
    .palate { fill: none; stroke: var(--text); stroke-width: 3; stroke-linecap: round; }
    .tooth { fill: #f4f4f6; stroke: #b8b8c0; stroke-width: 1; }
    .tongue { fill: #e66b7d; stroke: #b84a5a; stroke-width: 1.5; }
    .lip { fill: #d9707f; stroke: #a94c5a; stroke-width: 1; }
    .air { fill: none; stroke: #6fb6ff; stroke-width: 2; stroke-dasharray: 5 4; }
    .air.faint { opacity: 0.55; }
    .arrowhead { fill: #6fb6ff; }
    .contact { fill: none; stroke: #ffd24a; stroke-width: 2.5; }
    .contact.narrow { stroke-dasharray: 3 2; }
    .voice { fill: none; stroke: #ffd24a; stroke-width: 2; stroke-linejoin: round; }
    .voice.off { stroke: var(--text-muted); stroke-dasharray: 2 3; }
  `,
})
export class Mouth {
  /** Símbolo IPA do som a mostrar. */
  readonly symbol = input.required<string>();
  /** Só a imagem, sem a legenda. */
  readonly compact = input(false);

  protected readonly data = computed(() => {
    const info = soundInfo(this.symbol());
    if (!info) return null;
    const f = info.features;
    const pose = f.kind === 'vowel' ? vowelPose(f) : consonantPose(f);
    return { pose, g: geometry(pose), caption: describe(f) };
  });
}
