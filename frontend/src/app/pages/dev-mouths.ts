import { Component } from '@angular/core';
import { Mouth } from '../shared/mouth';
import { SOUNDS } from '../core/phonetics';

/** Galeria de todos os diagramas da boca (para o grupo rever). Abrir em /dev/bocas */
@Component({
  selector: 'mms-dev-mouths',
  imports: [Mouth],
  template: `
    <div class="screen">
      <h1 class="screen-title">Diagramas da boca</h1>
      <p class="subtitle">Um por cada som do português, gerado a partir dos traços fonéticos.</p>
      <div class="grid">
        @for (s of sounds; track s.symbol) {
          <div class="card">
            <div class="head"><span class="ipa sym">{{ s.symbol }}</span> <span class="muted">{{ s.example }}</span></div>
            <mms-mouth [symbol]="s.symbol" [compact]="true" [front]="true" />
          </div>
        }
      </div>
    </div>
  `,
  styles: `
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
    .card { padding: 8px; margin: 0; }
    .head { display: flex; gap: 6px; align-items: baseline; margin-bottom: 4px; }
    .sym { font-weight: 700; font-size: 1.1rem; }
  `,
})
export class DevMouthsPage {
  protected readonly sounds = SOUNDS;
}
