import { Component, computed, input, output } from '@angular/core';
import { soundInfo } from '../core/phonetics';
import { canSpeak, speak } from '../core/speech';
import { Icon } from './icon';
import { Mouth } from './mouth';

/** Cartão para aprender um símbolo IPA antes de o praticar (unidade 1). */
@Component({
  selector: 'mms-learn-card',
  imports: [Icon, Mouth],
  template: `
    @if (info(); as s) {
      <div class="label">Novo som</div>
      <div class="card hero">
        <div class="ipa symbol">{{ s.symbol }}</div>
        <div class="name">{{ s.name }}</div>
        <div class="example">
          como em <strong>{{ before() }}<mark>{{ s.letters }}</mark>{{ after() }}</strong>
          @if (speakable) {
            <button type="button" class="listen" (click)="listen()" aria-label="Ouvir a palavra de exemplo">
              <mms-icon name="speaker" [size]="16" />
            </button>
          }
        </div>
      </div>
      <div class="card">
        <div class="section">Como se diz</div>
        <p>{{ s.howTo }}</p>
        <mms-mouth [symbol]="s.symbol" />
      </div>
      <div class="spacer"></div>
      <button class="btn" (click)="next.emit()">Praticar</button>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; flex: 1; }
    .hero { text-align: center; padding: 20px 16px; }
    .symbol { font-size: 4rem; font-weight: 600; line-height: 1.1; }
    .name { color: var(--text-muted); margin-bottom: 8px; }
    .example { display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 1.1rem; }
    mark { background: none; color: var(--ok); text-decoration: underline; text-underline-offset: 3px; }
    .listen {
      width: 34px; height: 34px; border-radius: 50%; border: none; background: var(--surface-2); color: var(--text);
      display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
    }
    .section { font-weight: 700; margin-bottom: 4px; }
    p { font-size: 0.9rem; margin: 0 0 12px; }
  `,
})
export class LearnCard {
  readonly symbol = input.required<string>();
  readonly next = output<void>();
  protected readonly speakable = canSpeak();
  protected readonly info = computed(() => soundInfo(this.symbol()));

  // Destaca as letras do exemplo que representam o som
  private readonly split = computed(() => {
    const s = this.info();
    if (!s) return ['', ''];
    const i = s.example.toLowerCase().indexOf(s.letters.toLowerCase());
    return i < 0 ? [s.example, ''] : [s.example.slice(0, i), s.example.slice(i + s.letters.length)];
  });
  protected readonly before = computed(() => this.split()[0]);
  protected readonly after = computed(() => this.split()[1]);

  protected listen(): void {
    const s = this.info();
    if (s) speak(s.example, true);
  }
}
