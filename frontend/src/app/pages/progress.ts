import { Component, computed, inject, signal } from '@angular/core';
import { Api, Stats } from '../core/api';
import { soundInfo } from '../core/phonetics';

/** 10 · Progresso (SRS FR-10, FR-11, FR-12) */
@Component({
  selector: 'mms-progress',
  template: `
    <div class="screen">
      <div style="height:16px"></div>
      <h1 class="screen-title" style="margin-bottom:20px">O meu progresso</h1>
      @if (stats(); as s) {
        @if (s.total_attempts === 0) {
          <p class="empty-msg muted">Ainda não fizeste nenhum exercício. Começa no Percurso!</p>
        } @else {
          <div class="card">
            <div class="head">
              <span class="muted">Precisão · esta semana</span>
              <strong>{{ weekAccuracy() ?? '—' }}{{ weekAccuracy() !== null ? '%' : '' }}</strong>
            </div>
            <div class="chart">
              @for (d of week(); track d.date) {
                <div class="col" [class.future]="d.future">
                  <span class="bar" [class.last]="d.today" [class.empty]="d.accuracy === null"
                        [style.height.%]="d.accuracy ?? 4"
                        [title]="d.future ? '' : d.accuracy !== null ? d.accuracy + '%' : 'Sem treino'"></span>
                  <span class="day" [class.today]="d.today">{{ d.letter }}</span>
                </div>
              }
            </div>
          </div>

          <div class="totals">
            <div class="card"><div class="num">{{ s.total_attempts }}</div><div class="muted">tentativas</div></div>
            <div class="card"><div class="num">{{ s.average }}%</div><div class="muted">média geral</div></div>
            <div class="card"><div class="num">{{ s.current_level }}/4</div><div class="muted">unidade</div></div>
          </div>

          @if (s.weak_sounds.length) {
            <h2 class="section-title">Sons que mais falhas</h2>
            @for (w of s.weak_sounds; track w.sound) {
              <div class="card weak">
                <span class="ipa sym">{{ w.sound }}</span>
                <div class="grow">
                  <div class="muted small">{{ name(w.sound) }}</div>
                  <div class="progress-bar"><span [style.width.%]="w.accuracy"></span></div>
                </div>
                <span class="muted pct">{{ w.accuracy }}%</span>
              </div>
            }
          }

          <h2 class="section-title">Por palavra</h2>
          @for (it of s.items; track it.contentitem_id) {
            <div class="row-card">
              <div class="grow"><div class="title">{{ it.text }}</div><div class="muted">{{ it.attempts }} tentativa(s) · melhor {{ it.best_score }}%</div></div>
              <strong>{{ it.last_score }}%</strong>
            </div>
          }
        }
      } @else {
        <p class="empty-msg muted">A carregar…</p>
      }
    </div>
  `,
  styles: `
    /* Mensagem sem caixa, ao centro do espaço livre do ecrã */
    .empty-msg { flex: 1; display: flex; align-items: center; justify-content: center; text-align: center; margin: 0 0 64px; padding: 0 12px; font-size: 1rem; }
    .head { display: flex; justify-content: space-between; align-items: center; }
    .chart { display: flex; align-items: stretch; gap: 8px; height: 120px; margin-top: 14px; }
    .col { flex: 1; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 4px; }
    .bar { width: 100%; background: var(--surface-2); border-radius: 4px; }
    .bar { background: color-mix(in srgb, var(--u3) 45%, var(--surface-2)); }
    .bar.last { background: var(--u3); }
    .bar.empty { opacity: 0.4; }
    .day { font-size: 0.65rem; color: var(--text-muted); }
    .day.today { color: var(--text); font-weight: 700; }
    .col.future { opacity: 0.35; }
    .totals { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .totals .card { text-align: center; padding: 12px 6px; margin: 0; }
    .num { font-size: 1.5rem; font-weight: 700; }
    .weak { display: flex; align-items: center; gap: 12px; padding: 12px 16px; }
    .sym { width: 44px; font-weight: 700; font-size: 1.2rem; color: var(--u2); }
    .weak .progress-bar > span { background: var(--u2); }
    .grow { flex: 1; }
    .small { font-size: 0.7rem; margin-bottom: 4px; }
    .pct { width: 36px; text-align: right; }
  `,
})
export class ProgressPage {
  protected readonly stats = signal<Stats | null>(null);

  constructor() {
    inject(Api).get<Stats>('/progress').then((s) => this.stats.set(s)).catch(() => undefined);
  }

  /** Semana atual, de segunda a domingo (os dias que ainda não chegaram ficam apagados). */
  protected readonly week = computed(() => {
    const days = this.stats()?.days ?? [];
    if (!days.length) return [];
    const byDate = new Map(days.map((d) => [d.date, d]));
    const [y, m, d] = days[days.length - 1].date.split('-').map(Number); // hoje (dia do servidor)
    const today = new Date(Date.UTC(y, m - 1, d));
    const monday = new Date(today);
    monday.setUTCDate(today.getUTCDate() - ((today.getUTCDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => {
      const day = new Date(monday);
      day.setUTCDate(monday.getUTCDate() + i);
      const iso = day.toISOString().slice(0, 10);
      const info = byDate.get(iso);
      return {
        date: iso, letter: ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'][day.getUTCDay()],
        accuracy: info?.accuracy ?? null, attempts: info?.attempts ?? 0,
        today: day.getTime() === today.getTime(), future: day > today,
      };
    });
  });

  /** Precisão média desta semana (cada tentativa conta igual). */
  protected readonly weekAccuracy = computed(() => {
    let sum = 0, n = 0;
    for (const d of this.week()) {
      if (d.accuracy !== null) { sum += d.accuracy * d.attempts; n += d.attempts; }
    }
    return n ? Math.round(sum / n) : null;
  });

  protected name(sound: string): string {
    const s = soundInfo(sound);
    return s ? `${s.name}, como em “${s.example}”` : '';
  }
}
