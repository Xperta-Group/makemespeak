import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { API_URL, Item } from '../core/api';
import { AuthService } from '../core/auth.service';
import { SOUNDS, SoundInfo } from '../core/phonetics';
import { speakSound } from '../core/speech';
import { Exercise } from '../shared/exercise';
import { Icon } from '../shared/icon';
import { Mouth } from '../shared/mouth';

/** Símbolos por linha: 6 no telemóvel, 9 em ecrãs maiores (tablet e computador). */
const WIDE = '(min-width: 600px)';

/**
 * IPA — item da barra de navegação dedicado ao alfabeto fonético (reunião 4).
 * Ao tocar num símbolo, a explicação abre logo por baixo dele, na própria grelha,
 * com a boca vista de lado e de frente.
 */
@Component({
  selector: 'mms-ipa',
  imports: [Exercise, Icon, Mouth],
  template: `
    <div class="screen">
      <div style="height:16px"></div>
      <h1 class="screen-title">Alfabeto fonético</h1>
      <p class="subtitle">Os sons do português. Toca num símbolo para veres e ouvires como se diz.</p>

      @for (g of groups; track g.title) {
        <h2 class="section-title">{{ g.title }}</h2>
        <div class="grid" [style.--cols]="cols()">
          @for (s of g.sounds; track s.symbol; let i = $index) {
            <button class="sym ipa" [class.active]="selected()?.symbol === s.symbol"
                    [attr.aria-expanded]="selected()?.symbol === s.symbol" (click)="toggle(s)">{{ s.symbol }}</button>

            @if (selected(); as sel) {
              @if (indexIn(g.sounds, sel) >= 0 && i === rowEnd(indexIn(g.sounds, sel), g.sounds.length, cols())) {
                <div class="detail" [style.--col]="indexIn(g.sounds, sel) % cols()">
                  <div class="head">
                    <div class="ipa sym-big">{{ sel.symbol }}</div>
                    <div class="grow">
                      <div class="name">{{ sel.name }}</div>
                      <div class="muted">como em <strong class="example ipa">{{ sel.example }}</strong></div>
                    </div>
                    <button class="listen" type="button" (click)="listen(sel)" aria-label="Ouvir o som e a palavra-exemplo">
                      <mms-icon name="speaker" [size]="20" />
                    </button>
                  </div>
                  <p>{{ sel.howTo }}</p>
                  <mms-mouth [symbol]="sel.symbol" />

                  <!-- Prática livre (só aprendizes): não conta para o percurso nem para o progresso -->
                  @if (practiceItems()?.[sel.symbol]; as item) {
                    @if (practising()) {
                      <div class="practice">
                        <div class="practice-head">
                          <span>Praticar <span class="ipa">{{ item.text }}</span></span>
                          <button class="close" type="button" (click)="practising.set(false)" aria-label="Fechar a prática">
                            <mms-icon name="x" [size]="16" [stroke]="3" />
                          </button>
                        </div>
                        <p class="muted note">Só treino: não conta para as lições nem para o progresso.</p>
                        <mms-exercise [item]="item" [soundPractice]="true" (done)="practising.set(false)" />
                      </div>
                    } @else {
                      <button class="btn practice-btn" type="button" (click)="practising.set(true)">
                        <mms-icon name="mic" [size]="18" /> Praticar este som
                      </button>
                    }
                  }
                </div>
              }
            }
          }
        </div>
      }
    </div>
  `,
  styles: `
    .grid { display: grid; grid-template-columns: repeat(var(--cols), 1fr); gap: 8px; }
    @media (min-width: 1024px) { .grid { gap: 10px; } .sym { font-size: 1.6rem; } }
    .sym {
      aspect-ratio: 1; border: none; border-radius: 12px; background: var(--surface); color: var(--text);
      font-size: 1.4rem; font-weight: 700; cursor: pointer; position: relative;
    }
    .sym.active { background: var(--u1); color: var(--on-unit); }
    /* Painel que abre por baixo da linha do símbolo escolhido, com uma seta a apontar para ele */
    .detail {
      grid-column: 1 / -1; position: relative; margin: 4px 0 6px; padding: 16px;
      background: var(--surface); border-radius: 18px; border: 2px solid var(--u1);
      animation: open 0.2s ease-out;
    }
    .detail::before {
      content: ''; position: absolute; top: -9px; width: 14px; height: 14px; background: var(--surface);
      border-left: 2px solid var(--u1); border-top: 2px solid var(--u1); transform: rotate(45deg);
      left: calc((100% + 8px) / var(--cols) * var(--col) + (100% + 8px) / var(--cols) / 2 - 13px);
    }
    @keyframes open { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
    .head { display: flex; align-items: center; gap: 14px; }
    .sym-big { font-size: 3.2rem; font-weight: 700; min-width: 60px; text-align: center; color: var(--u1); line-height: 1; }
    .grow { flex: 1; }
    .name { font-weight: 700; font-size: 1.05rem; }
    .example { color: var(--text); font-size: 1.15rem; }
    .detail p { font-size: 0.92rem; margin: 12px 0 14px; }
    .practice-btn { margin-top: 14px; width: 100%; }
    .practice { margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--border); display: flex; flex-direction: column; }
    .practice-head { display: flex; align-items: center; justify-content: space-between; font-weight: 700; }
    .practice .note { font-size: 0.8rem; margin: 4px 0 10px; }
    .close {
      width: 32px; height: 32px; border-radius: 50%; border: none; cursor: pointer;
      background: var(--surface-2); color: var(--text); display: flex; align-items: center; justify-content: center;
    }
    .listen {
      width: 44px; height: 44px; border-radius: 50%; border: none; cursor: pointer; flex-shrink: 0;
      background: var(--primary); color: var(--on-primary); display: flex; align-items: center; justify-content: center;
    }
  `,
})
export class IpaPage {
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly mq = matchMedia(WIDE);
  private readonly phone = document.documentElement.classList.contains('phone-preview');
  protected readonly cols = signal(this.mq.matches && !this.phone ? 9 : 6);

  constructor() {
    const update = () => this.cols.set(this.mq.matches && !this.phone ? 9 : 6);
    this.mq.addEventListener('change', update);
    inject(DestroyRef).onDestroy(() => this.mq.removeEventListener('change', update));
    this.loadPractice();

    // Vindo do "Som do dia" (Início): abre logo esse som
    const slug = inject(ActivatedRoute).snapshot.queryParamMap.get('som');
    const sound = SOUNDS.find((x) => x.slug === slug);
    if (sound) this.toggle(sound);
  }
  protected readonly groups = [
    { title: 'Vogais orais', sounds: SOUNDS.slice(0, 9) },
    { title: 'Vogais nasais', sounds: SOUNDS.slice(9, 14) },
    { title: 'Semivogais', sounds: SOUNDS.slice(14, 16) },
    { title: 'Consoantes', sounds: SOUNDS.slice(16) },
  ];
  protected readonly selected = signal<SoundInfo | null>(null);

  protected indexIn(list: SoundInfo[], s: SoundInfo): number {
    return list.indexOf(s);
  }

  /** Último índice da linha onde está o símbolo — é aí que o painel abre. */
  protected rowEnd(i: number, length: number, cols: number): number {
    return Math.min(length - 1, Math.floor(i / cols) * cols + cols - 1);
  }

  /** Exercício de cada som (por símbolo IPA), para a prática livre. Só para aprendizes. */
  protected readonly practiceItems = signal<Record<string, Item> | null>(null);
  protected readonly practising = signal(false);

  private loadPractice(): void {
    if (inject(AuthService).mode() !== 'learner') return;
    inject(HttpClient).get<Record<string, Item>>(`${API_URL}/practice/sounds`)
      .subscribe({ next: (items) => this.practiceItems.set(items), error: () => this.practiceItems.set(null) });
  }

  protected toggle(s: SoundInfo): void {
    this.practising.set(false);
    this.selected.set(this.selected() === s ? null : s);
    if (this.selected()) {
      setTimeout(() => this.host.nativeElement.querySelector('.detail')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    }
  }

  protected listen(s: SoundInfo): void {
    speakSound(s);
  }
}
