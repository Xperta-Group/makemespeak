import { Component, computed, signal } from '@angular/core';
import { SOUNDS, SoundInfo } from '../core/phonetics';
import { canSpeak, speak } from '../core/speech';
import { Icon } from '../shared/icon';
import { Mouth } from '../shared/mouth';

/**
 * IPA — item da barra de navegação dedicado ao alfabeto fonético (reunião 4).
 * Cada som tem exemplo, explicação e o diagrama da boca.
 */
@Component({
  selector: 'mms-ipa',
  imports: [Icon, Mouth],
  template: `
    <div class="screen">
      <div style="height:16px"></div>
      <h1 class="screen-title">Alfabeto fonético</h1>
      <p class="subtitle">Os sons do português. Toca num símbolo para ver como se diz.</p>

      @if (selected(); as s) {
        <div class="card detail">
          <div class="head">
            <div class="ipa sym-big">{{ s.symbol }}</div>
            <div class="grow">
              <div class="name">{{ s.name }}</div>
              <div class="muted">como em <strong class="example">{{ s.example }}</strong></div>
            </div>
            @if (speakable) {
              <button class="listen" type="button" (click)="listen(s)" aria-label="Ouvir o exemplo"><mms-icon name="speaker" [size]="18" /></button>
            }
          </div>
          <p>{{ s.howTo }}</p>
          <mms-mouth [symbol]="s.symbol" />
        </div>
      }

      @for (g of groups; track g.title) {
        <h2 class="section-title">{{ g.title }}</h2>
        <div class="grid">
          @for (s of g.sounds; track s.symbol) {
            <button class="sym ipa" [class.active]="selected().symbol === s.symbol" (click)="select(s)">{{ s.symbol }}</button>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; }
    .sym {
      aspect-ratio: 1; border: none; border-radius: 10px; background: var(--surface); color: var(--text);
      font-size: 1.15rem; cursor: pointer;
    }
    .sym.active { background: var(--primary); color: var(--on-primary); }
    .head { display: flex; align-items: center; gap: 14px; }
    .sym-big { font-size: 2.6rem; font-weight: 600; min-width: 56px; text-align: center; }
    .grow { flex: 1; }
    .name { font-weight: 700; }
    .example { color: var(--text); }
    .detail p { font-size: 0.85rem; margin: 10px 0 12px; }
    .listen {
      width: 40px; height: 40px; border-radius: 50%; border: none; cursor: pointer;
      background: var(--primary); color: var(--on-primary); display: flex; align-items: center; justify-content: center;
    }
  `,
})
export class IpaPage {
  protected readonly speakable = canSpeak();
  protected readonly groups = [
    { title: 'Vogais orais', sounds: SOUNDS.slice(0, 9) },
    { title: 'Vogais nasais', sounds: SOUNDS.slice(9, 14) },
    { title: 'Semivogais', sounds: SOUNDS.slice(14, 16) },
    { title: 'Consoantes', sounds: SOUNDS.slice(16) },
  ];
  protected readonly selected = signal<SoundInfo>(SOUNDS[0]);

  protected select(s: SoundInfo): void {
    this.selected.set(s);
    document.querySelector('mms-shell main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected listen(s: SoundInfo): void {
    speak(s.example, true);
  }
}
