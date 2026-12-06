import { Component, computed, input } from '@angular/core';
import { Features, describe, soundInfo } from '../core/phonetics';
import { TONGUE_SHAPES } from './tongue-shapes';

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
  shape: string;               // contorno da língua (tongue-shapes.ts)
  lips: 'spread' | 'neutral' | 'rounded' | 'closed' | 'labiodental';
  velumDown: boolean;
  voiced: boolean;
  contact?: Pt;                // onde se forma o aperto/contacto
  contactKind?: 'closure' | 'narrow';
  airMouth: boolean;
  bulge: number;               // quanto a superfície da língua é arredondada (0–1)
}


function vowelPose(f: Extract<Features, { kind: 'vowel' }>): Pose {
  const jaw = { close: 2, 'close-mid': 6, mid: 9, 'open-mid': 13, open: 18 }[f.height];
  // Contorno real da língua para esta vogal (ver tongue-shapes.ts)
  const shape = {
    front: { close: 'i', 'close-mid': 'e', mid: 'e', 'open-mid': 'E', open: 'a' },
    central: { close: '1', 'close-mid': '1', mid: '6', 'open-mid': '6', open: 'a' },
    back: { close: 'u', 'close-mid': 'o', mid: 'o', 'open-mid': 'O', open: 'O' },
  }[f.backness][f.height];
  return {
    jaw, shape, velumDown: f.nasal, voiced: true, airMouth: true, bulge: f.height === 'close' ? 0.5 : 1,
    lips: f.rounded ? 'rounded' : f.height === 'close' && f.backness === 'front' ? 'spread' : 'neutral',
  };
}

function consonantPose(f: Extract<Features, { kind: 'consonant' }>): Pose {
  const nasal = f.manner === 'nasal';
  const closure = f.manner === 'stop' || nasal || f.manner === 'lateral' || f.manner === 'tap';
  const base: Pose = {
    jaw: 4, shape: 'rest',
    lips: 'neutral', velumDown: nasal, voiced: f.voiced, airMouth: !nasal,
    contactKind: closure ? 'closure' : 'narrow', bulge: 0.55,
  };
  switch (f.place) {
    case 'bilabial':
      return { ...base, jaw: 3, shape: 'p', lips: 'closed', contact: [33, 96] };
    case 'labiodental':
      return { ...base, jaw: 3, shape: 'f', lips: 'labiodental', contact: [47, 104] };
    case 'alveolar':
      return { ...base, jaw: 3, shape: f.manner === 'fricative' ? 's' : 't', contact: [65, 87] };
    case 'postalveolar':
      return { ...base, jaw: 3, shape: 'S', lips: 'rounded', contact: [79, 80] };
    case 'palatal':
      return { ...base, jaw: 3, shape: 'nh', contact: [90, 79] };
    case 'velar':
      return { ...base, jaw: 5, shape: 'k', contact: [140, 89] };
    case 'uvular':
      return { ...base, jaw: 6, shape: 'R', contact: [162, 99] };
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

// Céu da boca (palato duro), tirado do mesmo desenho anatómico que as línguas
const PALATE: Pt[] = [[56.1, 91.1], [60.3, 89.8], [64.4, 84.9], [68.6, 80.0], [72.7, 77.8], [76.8, 77.5], [81.0, 77.5], [85.1, 77.6], [89.3, 77.9], [93.4, 78.3], [97.5, 78.7], [101.7, 79.3], [105.8, 80.0], [110.0, 80.7], [114.1, 81.5], [118.2, 82.2], [122.4, 83.0], [126.5, 83.8], [130.7, 84.7]];
const PALATE_PATH = smooth(PALATE);
function palateY(x: number): number {
  const v = [...PALATE, [146, 92] as Pt];
  for (let i = 0; i < v.length - 1; i++) {
    if (x >= v[i][0] && x <= v[i + 1][0]) return v[i][1] + (v[i + 1][1] - v[i][1]) * (x - v[i][0]) / (v[i + 1][0] - v[i][0]);
  }
  return x < v[0][0] ? v[0][1] : v[v.length - 1][1];
}

function geometry(pose: Pose) {
  const j = pose.jaw;
  const c = TONGUE_SHAPES[pose.shape] ?? TONGUE_SHAPES['rest'];

  // Língua: contorno real (ver tongue-shapes.ts). Como num corte anatómico, a língua não
  // "flutua": continua para baixo até ao chão da boca e à garganta, por isso a parte de
  // baixo vai desvanecendo em vez de ter uma margem.
  const outline = smooth(c);
  const tongue = `${outline} L 146 186 L 128 200 L 96 200 L 70 178 Z`;
  const first = c.findIndex(p => p[1] < 150);
  let last = c.length - 1;
  while (last > 0 && c[last][1] > 165) last--;
  const tongueEdge = smooth(c.slice(Math.max(first, 0), last + 1));

  // Caminho do ar pela boca: a meio caminho entre a língua e o céu da boca, até sair pelos lábios
  const topAt = (x: number) => {
    const ys = c.filter(p => Math.abs(p[0] - x) < 4 && p[1] < 150).map(p => p[1]);
    return ys.length ? Math.min(...ys) : undefined;
  };
  const mouthY = pose.lips === 'labiodental' ? 103 : pose.lips === 'closed' ? 94 : (88 + 108 + j) / 2 - (pose.lips === 'rounded' ? 3 : 0);
  const airPts: Pt[] = [];
  for (const x of [146, 126, 106, 88, 72]) {
    const t = topAt(x);
    if (t !== undefined) airPts.push([x, (t + palateY(x)) / 2]);
  }
  const air = smooth([...airPts, [56, mouthY + 1], [24, mouthY]]);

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
    ? `M 130.7 84.7 C 142 89, 150 100, 152 114`
    : `M 130.7 84.7 C 146 89, 160 93, 172 95`;

  return { tongue, tongueEdge, upperLip, lowerLip, faceTop, faceBottom, lowerTeeth, velum, air };
}


// ---------------------------------------------------------------- vista de frente

interface FrontPose {
  w: number;               // largura da abertura da boca
  h: number;               // altura da abertura
  lips: 'open' | 'closed' | 'labiodental';
  rounded: boolean;
  tongue: 'low' | 'tip-up' | 'mid-up' | 'hidden';
  nasal: boolean;
  teeth?: boolean;         // false: os lábios tapam os dentes
}

function frontPose(f: Features): FrontPose {
  if (f.kind === 'vowel') {
    if (f.rounded) {
      // Lábios arredondados e projetados: abertura pequena e redonda, os lábios tapam os dentes
      const h = { close: 8, 'close-mid': 13, mid: 16, 'open-mid': 22, open: 26 }[f.height];
      return { w: h + 10, h, lips: 'open', rounded: true, tongue: h >= 13 ? 'low' : 'hidden', nasal: f.nasal, teeth: false };
    }
    const h = { close: 6, 'close-mid': 12, mid: 18, 'open-mid': 26, open: 34 }[f.height];
    const w = f.backness === 'front' ? 84 : 66;
    return { w, h, lips: 'open', rounded: false, tongue: h >= 12 ? 'low' : 'hidden', nasal: f.nasal };
  }
  const nasal = f.manner === 'nasal';
  const closure = f.manner === 'stop' || nasal || f.manner === 'lateral' || f.manner === 'tap';
  switch (f.place) {
    case 'bilabial':
      return { w: 0, h: 0, lips: 'closed', rounded: false, tongue: 'hidden', nasal };
    case 'labiodental':
      return { w: 60, h: 8, lips: 'labiodental', rounded: false, tongue: 'hidden', nasal };
    case 'alveolar':
      return { w: 62, h: closure ? 12 : 6, lips: 'open', rounded: false, tongue: closure ? 'tip-up' : 'hidden', nasal };
    case 'postalveolar':
      return { w: 40, h: 10, lips: 'open', rounded: true, tongue: 'hidden', nasal };
    case 'palatal':
      return { w: 62, h: 12, lips: 'open', rounded: false, tongue: 'mid-up', nasal };
    case 'velar':
      return { w: 62, h: 12, lips: 'open', rounded: false, tongue: 'low', nasal };
    case 'uvular':
      return { w: 62, h: 14, lips: 'open', rounded: false, tongue: 'low', nasal };
  }
}

// Vista de frente: parte de baixo da cara (do nariz ao queixo), boca em destaque.
const CX = 80, CY = 66;

function frontGeometry(p: FrontPose) {
  const closed = p.lips === 'closed', ld = p.lips === 'labiodental';
  const h = closed ? 0 : ld ? 6 : p.h * 0.95;                     // abertura ao centro
  const half = closed ? 34 : ld ? 32 : p.rounded ? p.w / 2 + 9 : p.w / 2 + 5;
  const tU = p.rounded ? 11 : 9;                                    // espessura lábio de cima
  const tL = p.rounded ? 14 : 12;                                   // espessura lábio de baixo
  const L = CX - half, R = CX + half;
  const top = CY - h / 2, bot = CY + h / 2;
  const bow = Math.min(10, half * 0.3);                             // distância dos picos do arco de cupido

  // Arestas interiores (onde os lábios se tocam / limites da abertura)
  const innerTop = `C ${L + half * 0.35} ${CY - h * 0.62}, ${CX - half * 0.3} ${top}, ${CX} ${top} C ${CX + half * 0.3} ${top}, ${R - half * 0.35} ${CY - h * 0.62}, ${R} ${CY}`;
  const innerBot = `C ${R - half * 0.35} ${CY + h * 0.62}, ${CX + half * 0.3} ${bot}, ${CX} ${bot} C ${CX - half * 0.3} ${bot}, ${L + half * 0.35} ${CY + h * 0.62}, ${L} ${CY}`;

  // Lábio de cima: contorno exterior com arco de cupido, fecha pela aresta interior
  const uy = top - tU;
  const upperLip =
    `M ${L} ${CY} C ${L + half * 0.2} ${CY - (h / 2 + tU) * 0.55}, ${CX - bow - half * 0.35} ${uy + 1}, ${CX - bow} ${uy}` +
    ` Q ${CX - bow / 2} ${uy - 0.5}, ${CX} ${uy + 3} Q ${CX + bow / 2} ${uy - 0.5}, ${CX + bow} ${uy}` +
    ` C ${CX + bow + half * 0.35} ${uy + 1}, ${R - half * 0.2} ${CY - (h / 2 + tU) * 0.55}, ${R} ${CY}` +
    ` C ${R - half * 0.35} ${CY - h * 0.62}, ${CX + half * 0.3} ${top}, ${CX} ${top} C ${CX - half * 0.3} ${top}, ${L + half * 0.35} ${CY - h * 0.62}, ${L} ${CY} Z`;

  // Lábio de baixo: mais cheio; no f/v fica recolhido por baixo dos dentes
  const lTop = ld ? CY + 4 : bot;
  const ly = (ld ? lTop + 8 : bot + tL);
  const lL = ld ? L + 6 : L, lR = ld ? R - 6 : R;
  const lowerLip = ld
    ? `M ${lL} ${lTop} Q ${CX} ${lTop - 2} ${lR} ${lTop} C ${lR - 4} ${ly + 2}, ${CX + half * 0.4} ${ly}, ${CX} ${ly} C ${CX - half * 0.4} ${ly}, ${lL + 4} ${ly + 2}, ${lL} ${lTop} Z`
    : `M ${L} ${CY} C ${L + half * 0.35} ${CY + h * 0.62}, ${CX - half * 0.3} ${bot}, ${CX} ${bot} C ${CX + half * 0.3} ${bot}, ${R - half * 0.35} ${CY + h * 0.62}, ${R} ${CY}` +
      ` C ${R - half * 0.12} ${CY + (h / 2 + tL) * 0.75}, ${CX + half * 0.45} ${ly}, ${CX} ${ly} C ${CX - half * 0.45} ${ly}, ${L + half * 0.12} ${CY + (h / 2 + tL) * 0.75}, ${L} ${CY} Z`;

  const opening = `M ${L} ${CY} ${innerTop} ${innerBot} Z`;
  const tongue =
    p.tongue === 'low' ? { cx: CX, cy: bot + 1, rx: half * 0.55, ry: Math.max(3, h * 0.32) }
    : p.tongue === 'tip-up' ? { cx: CX, cy: top + 5, rx: 7, ry: 4 }
    : p.tongue === 'mid-up' ? { cx: CX, cy: CY + 1, rx: half * 0.55, ry: h / 2 }
    : null;
  const teethW = Math.min(half * 1.3, 44);

  return {
    opening, upperLip, lowerLip, tongue,
    lipLine: closed ? `M ${L} ${CY} C ${CX - half * 0.4} ${CY + 1.5}, ${CX + half * 0.4} ${CY + 1.5}, ${R} ${CY}` : null,
    highlight: { cx: CX, cy: (ld ? lTop + 4 : bot + tL * 0.45), rx: half * 0.35, ry: ld ? 1.5 : tL * 0.18 },
    upperTeeth: ld ? { x: CX - 15, y: CY - 3, w: 30, h: 8 } : h > 3 && p.teeth !== false ? { x: CX - teethW / 2, y: top - 2, w: teethW, h: Math.min(9, h * 0.45 + 3) } : null,
    lowerTeeth: h >= 14 && p.teeth !== false ? { x: CX - teethW / 2 + 4, y: bot - 5, w: teethW - 8, h: 5 } : null,
    corners: [L, R],
  };
}

let mouthIds = 0;

@Component({
  selector: 'mms-mouth',
  template: `
    @if (data(); as d) {
      <figure [class.compact]="compact()" [class.both]="front()">
        <div class="views">
        <div class="view">
        <svg viewBox="0 0 200 200" role="img" [attr.aria-label]="'Boca vista de lado, som ' + symbol()">
          <!-- cavidade nasal e garganta -->
          <path class="cavity" d="M 34 58 C 70 62, 120 58, 168 62 L 172 90 C 160 86, 146 82, 131 80 C 112 76, 90 72, 74 73 C 66 75, 62 80, 58 86 L 48 84 L 36 78 Z" />
          <path class="cavity" d="M 172 60 C 180 80, 178 140, 176 200 L 132 200 C 136 190, 146 186, 150 182 Z" />
          <!-- palato duro (céu da boca) e alvéolos -->
          <path class="palate" [attr.d]="palatePath" />
          <path class="palate" [attr.d]="d.g.velum" />
          <!-- cara -->
          <path class="face" [attr.d]="d.g.faceTop" />
          <path class="face" [attr.d]="d.g.faceBottom" />
          <!-- língua (por trás dos dentes) -->
          <path class="tongue side" [attr.d]="d.g.tongue" [style.fill]="'url(#' + gradId + ')'" />
          <path class="tongue-edge" [attr.d]="d.g.tongueEdge" />
          <!-- dentes -->
          <path class="tooth" d="M 48 86 L 55 87 L 56 103 L 50 106 Z" />
          <path class="tooth" [attr.d]="d.g.lowerTeeth" />
          <!-- lábios -->
          <!-- epiglote -->
          <path class="epiglottis" d="M 150 192 C 152 182, 156 175, 163 173" />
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
            <linearGradient [attr.id]="gradId" gradientUnits="userSpaceOnUse" x1="0" y1="78" x2="0" y2="184">
              <stop offset="0" stop-color="#f48d9b" />
              <stop offset="0.5" stop-color="#e06b7c" />
              <stop offset="0.72" stop-color="#c95466" stop-opacity="0.85" />
              <stop offset="1" stop-color="#b94a5d" stop-opacity="0" />
            </linearGradient>
            <marker id="mms-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" class="arrowhead" />
            </marker>
          </defs>
        </svg>
        @if (!compact()) { <span class="view-label">De lado</span> }
        </div>

        @if (!compact() || front()) {
          <div class="view">
          <svg viewBox="24 4 112 112" role="img" [attr.aria-label]="'Boca vista de frente, som ' + symbol()">
            <!-- parte de baixo da cara: maxilar, queixo e nariz -->
            <path class="head" d="M 10 0 C 12 46, 26 92, 58 112 C 70 119, 90 119, 102 112 C 134 92, 148 46, 150 0 Z" />
            <path class="face thin" d="M 66 0 C 65 5, 63 9, 60 13 C 54 20, 58 27, 68 26 C 73 29, 87 29, 92 26 C 102 27, 106 20, 100 13 C 97 9, 95 5, 94 0" />
            <path class="nostril" d="M 69 23 C 70 20, 76 20, 77 23 C 76 25, 70 25, 69 23 Z" />
            <path class="nostril" d="M 83 23 C 84 20, 90 20, 91 23 C 90 25, 84 25, 83 23 Z" />
            <!-- sulco entre o nariz e o lábio -->
            <path class="face faint" d="M 76 29 L 74 42" /><path class="face faint" d="M 84 29 L 86 42" />
            <!-- dobra do queixo -->
            <path class="face faint" d="M 68 101 Q 80 105 92 101" />
            @if (d.front.pose.nasal) {
              <path class="air" d="M 70 25 L 50 36" marker-end="url(#mms-arrow)" />
              <path class="air" d="M 90 25 L 110 36" marker-end="url(#mms-arrow)" />
            }

            <!-- boca -->
            @if (d.front.pose.lips === 'closed') {
              <path class="lip upper" [attr.d]="d.front.g.upperLip" />
              <path class="lip lower" [attr.d]="d.front.g.lowerLip" />
              <path class="lip-line" [attr.d]="d.front.g.lipLine" />
            } @else {
              <clipPath [attr.id]="clipId"><path [attr.d]="d.front.g.opening" /></clipPath>
              <path class="mouth-in" [attr.d]="d.front.g.opening" />
              <g [attr.clip-path]="'url(#' + clipId + ')'">
                @if (d.front.g.tongue; as t) {
                  <ellipse class="tongue" [attr.cx]="t.cx" [attr.cy]="t.cy" [attr.rx]="t.rx" [attr.ry]="t.ry" />
                }
                @if (d.front.pose.lips !== 'labiodental') {
                  @if (d.front.g.upperTeeth; as t) {
                    <rect class="tooth" [attr.x]="t.x" [attr.y]="t.y" [attr.width]="t.w" [attr.height]="t.h" rx="1.5" />
                    <path class="tooth-gap" [attr.d]="'M 80 ' + t.y + ' v ' + t.h + ' M ' + (80 - t.w / 4) + ' ' + t.y + ' v ' + t.h + ' M ' + (80 + t.w / 4) + ' ' + t.y + ' v ' + t.h" />
                  }
                }
                @if (d.front.g.lowerTeeth; as t) {
                  <rect class="tooth" [attr.x]="t.x" [attr.y]="t.y" [attr.width]="t.w" [attr.height]="t.h" rx="1.5" />
                }
              </g>
              @if (d.front.pose.lips === 'labiodental') {
                <!-- f/v: o lábio de baixo recolhe e os dentes de cima pousam nele -->
                <path class="lip lower" [attr.d]="d.front.g.lowerLip" />
                @if (d.front.g.upperTeeth; as t) {
                  <rect class="tooth" [attr.x]="t.x" [attr.y]="t.y" [attr.width]="t.w" [attr.height]="t.h" rx="1.5" />
                  <path class="tooth-gap" [attr.d]="'M 80 ' + t.y + ' v ' + t.h" />
                }
                <path class="lip upper" [attr.d]="d.front.g.upperLip" />
              } @else {
                <path class="lip upper" [attr.d]="d.front.g.upperLip" />
                <path class="lip lower" [attr.d]="d.front.g.lowerLip" />
              }
            }
            <ellipse class="lip-shine" [attr.cx]="d.front.g.highlight.cx" [attr.cy]="d.front.g.highlight.cy"
                     [attr.rx]="d.front.g.highlight.rx" [attr.ry]="d.front.g.highlight.ry" />
          </svg>
          @if (!compact()) { <span class="view-label">De frente</span> }
          </div>
        }
        </div>
        @if (!compact()) {
          <figcaption>
            @for (line of d.caption; track line) { <span>{{ line }}</span> }
          </figcaption>
        }
      </figure>
    }
  `,
  styles: `
    figure { margin: 0; display: flex; flex-direction: column; gap: 10px; }
    .views { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .compact .views { grid-template-columns: 1fr; }
    .compact.both .views { grid-template-columns: 1fr 1fr; }
    .view { display: flex; flex-direction: column; align-items: center; gap: 4px; }
    svg { width: 100%; height: auto; aspect-ratio: 1; border-radius: 14px; background: var(--surface-2); }
    .view-label { font-size: 0.72rem; color: var(--text-muted); }
    figcaption { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 0.78rem; color: var(--text-muted); }
    figcaption span::before { content: '• '; }
    .cavity { fill: var(--surface); stroke: none; }
    .face { fill: none; stroke: var(--text-muted); stroke-width: 2; stroke-linecap: round; }
    .palate { fill: none; stroke: var(--text); stroke-width: 3; stroke-linecap: round; }
    .tooth { fill: #f4f4f6; stroke: #b8b8c0; stroke-width: 1; }
    .tongue { fill: #e66b7d; stroke: #a8414f; stroke-width: 1.5; stroke-linejoin: round; }
    .tongue.side { stroke: none; }
    .tongue-edge { fill: none; stroke: #a8414f; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
    .epiglottis { fill: none; stroke: var(--text-muted); stroke-width: 2; stroke-linecap: round; opacity: 0.7; }
    .lip { fill: #d9707f; stroke: #a94c5a; stroke-width: 1; }
    .air { fill: none; stroke: #6fb6ff; stroke-width: 2; stroke-dasharray: 5 4; }
    .air.faint { opacity: 0.55; }
    .arrowhead { fill: #6fb6ff; }
    .contact { fill: none; stroke: #ffd24a; stroke-width: 2.5; }
    .contact.narrow { stroke-dasharray: 3 2; }
    .voice { fill: none; stroke: #ffd24a; stroke-width: 2; stroke-linejoin: round; }
    .voice.off { stroke: var(--text-muted); stroke-dasharray: 2 3; }
    .nostril { fill: var(--text-muted); opacity: 0.75; }
    .head { fill: var(--surface); stroke: var(--text-muted); stroke-width: 2; }
    .face.thin { stroke-width: 1.6; }
    .eye { fill: var(--text-muted); }
    .lip.upper { fill: #c45c6c; stroke: #8e3a48; stroke-width: 1; }
    .lip.lower { fill: #dc7a88; stroke: #8e3a48; stroke-width: 1; }
    .lip-shine { fill: #fff; opacity: 0.28; }
    .face.faint { stroke-width: 1.2; opacity: 0.55; }
    .tooth-gap { stroke: #c8c8d0; stroke-width: 0.8; }
    .mouth-in { fill: #3a0f1c; }
    .lip-line { fill: none; stroke: #8e3a48; stroke-width: 1.6; stroke-linecap: round; }
  `,
})
export class Mouth {
  /** Símbolo IPA do som a mostrar. */
  readonly symbol = input.required<string>();
  /** Só a imagem de lado, sem a legenda (usado na galeria). */
  readonly compact = input(false);
  /** Na versão compacta, mostrar também a vista de frente. */
  readonly front = input(false);
  protected readonly clipId = `mms-mouth-clip-${++mouthIds}`;
  protected readonly palatePath = PALATE_PATH;
  protected readonly gradId = `mms-tongue-grad-${mouthIds}`;

  protected readonly data = computed(() => {
    const info = soundInfo(this.symbol());
    if (!info) return null;
    const f = info.features;
    const pose = f.kind === 'vowel' ? vowelPose(f) : consonantPose(f);
    const fp = frontPose(f);
    return { pose, g: geometry(pose), front: { pose: fp, g: frontGeometry(fp) }, caption: describe(f) };
  });
}
