import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, Assignment, Path, Stats } from '../core/api';
import { AuthService } from '../core/auth.service';
import { Icon } from '../shared/icon';

/** Exercícios por dia para cumprir o objetivo de hoje. */
const DAILY_GOAL = 5;
const WEEKDAY = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const WEEKDAY_FULL = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/**
 * 03 · Início (aprendiz). O destaque é o próximo som a aprender, em grande,
 * na cor da unidade — o símbolo IPA é a imagem da app.
 */
@Component({
  selector: 'mms-home',
  imports: [RouterLink, Icon],
  template: `
    <div class="screen">
      <div class="top">
        <div>
          <h1 class="screen-title">Olá, {{ name() }}</h1>
          <p class="muted hello">Vamos treinar a tua pronúncia.</p>
        </div>
        @if (stats(); as s) {
          <div class="streak" [class.on]="s.streak > 0" [attr.aria-label]="s.streak + ' dias seguidos a treinar'">
            <mms-icon name="flame" [size]="18" [stroke]="2" />
            <strong>{{ s.streak }}</strong>
          </div>
        }
      </div>

      @if (stats(); as s) {
        <!-- A minha semana: objetivo de hoje + últimos 7 dias -->
        <section class="card today" aria-label="A minha semana">
          <div class="goal">
            <svg viewBox="0 0 64 64" class="ring" aria-hidden="true">
              <circle cx="32" cy="32" r="27" class="ring-bg" />
              <circle cx="32" cy="32" r="27" class="ring-fg" [class.done]="goalDone()"
                      [attr.stroke-dasharray]="ringLength" [attr.stroke-dashoffset]="ringLength * (1 - goalRatio())" />
            </svg>
            <div class="ring-label">
              @if (goalDone()) { <mms-icon name="check" [size]="26" [stroke]="3" /> }
              @else { <strong>{{ todayCount() }}</strong><span>/{{ goal }}</span> }
            </div>
            <div class="goal-text">
              <div class="goal-title">A minha semana</div>
              <div class="muted" [class.done-text]="goalDone()">
                @if (goalDone()) { Boa! Objetivo de hoje cumprido }
                @else { Hoje: {{ todayCount() }} de {{ goal }} exercícios completos }
              </div>
            </div>
          </div>
          <div class="week" role="list" aria-label="Esta semana, de segunda a domingo">
            @for (d of week(); track d.date) {
              <div class="day" role="listitem" [class.on]="d.trained" [class.is-today]="d.today" [class.future]="d.future"
                   [attr.aria-label]="d.full + (d.future ? '' : d.trained ? ': objetivo cumprido' : ': objetivo por cumprir')">
                <span class="dot">@if (d.trained) { <mms-icon name="check" [size]="14" [stroke]="3" /> }</span>
                <span class="letter">{{ d.letter }}</span>
              </div>
            }
          </div>
        </section>
      }

      @if (path(); as p) {
        @if (next(); as n) {
          <a class="hero" [routerLink]="['/licao', n.lesson.lesson_id]" [style.--accent]="'var(--u' + n.unit.level + ')'">
            <div class="hero-unit">Unidade {{ n.unit.level }}: {{ n.unit.title }}</div>
            <div class="glyphs ipa" [class.words]="!n.lesson.preview_is_ipa">
              @for (g of n.lesson.preview; track $index) { <span>{{ g }}</span> }
            </div>
            <div class="hero-title">{{ n.lesson.is_test ? 'Teste geral' : n.lesson.title }}</div>
            <div class="hero-bar"><span [style.width.%]="n.unitPercent"></span></div>
          </a>
          <a class="btn" [routerLink]="['/licao', n.lesson.lesson_id]">
            {{ n.lesson.items_done === 0 && n.unitPercent === 0 ? 'Começar' : 'Continuar' }}
          </a>
        } @else {
          <div class="card center"><strong>Concluíste o percurso todo!</strong><div class="muted">Podes repetir qualquer lição no Percurso.</div></div>
        }
      } @else {
        <div class="card muted">A carregar…</div>
      }


      @if (assignments().length) {
        <h2 class="section-title">Do teu tutor</h2>
        @for (a of assignments(); track a.assignment_id) {
          <a class="row-card" [routerLink]="['/tarefa', a.assignment_id]">
            <span class="task-word ipa">{{ a.item.text }}</span>
            <div class="grow muted">
              @if (a.completed) { Feito, melhor nota {{ a.best_score }}% } @else if (a.best_score !== null) { Melhor nota {{ a.best_score }}%, precisas de 80% } @else { Por fazer }
            </div>
            @if (a.completed) { <mms-icon name="check" [size]="18" /> } @else { <mms-icon name="chevron-right" [size]="18" /> }
          </a>
        }
      }
    </div>
  `,
  styles: `
    .top { display: flex; justify-content: space-between; align-items: flex-start; margin: 12px 0 18px; }
    .hello { margin: 0; }
    .streak {
      display: flex; align-items: center; gap: 4px; padding: 6px 12px; border-radius: 999px;
      background: var(--surface); color: var(--text-muted); font-size: 0.95rem;
    }
    .streak.on { color: var(--u2); }
    .hero {
      display: block; text-decoration: none; color: var(--on-unit);
      background: var(--accent); border-radius: 22px; padding: 18px 20px 20px; margin-bottom: 14px;
    }
    .hero-unit { font-size: 0.8rem; font-weight: 600; opacity: 0.75; }
    .glyphs { display: flex; flex-wrap: wrap; gap: 0 18px; margin: 14px 0 8px; line-height: 1; }
    .glyphs span { font-size: 4.25rem; font-weight: 700; }
    .glyphs.words { gap: 2px 14px; }
    .glyphs.words span { font-size: 2rem; }
    .hero-title { font-size: 1.15rem; font-weight: 700; margin-bottom: 12px; }
    .hero-bar { height: 8px; border-radius: 4px; background: color-mix(in srgb, var(--on-unit) 20%, transparent); overflow: hidden; }
    .hero-bar span { display: block; height: 100%; background: var(--on-unit); border-radius: 4px; }
    .task-word { font-size: 1.25rem; font-weight: 700; min-width: 72px; }

    /* Objetivo de hoje e semana */
    .today { display: flex; flex-direction: column; gap: 16px; padding: 16px 18px; margin: 0 0 16px; }
    .done-text { color: var(--u3); font-weight: 600; }
    .goal { display: flex; align-items: center; gap: 14px; position: relative; }
    .ring { width: 64px; height: 64px; transform: rotate(-90deg); flex-shrink: 0; }
    .ring-bg { fill: none; stroke: var(--surface-2); stroke-width: 7; }
    .ring-fg { fill: none; stroke: var(--primary); stroke-width: 7; stroke-linecap: round; transition: stroke-dashoffset 0.6s ease; }
    .ring-fg.done { stroke: var(--u3); }
    .ring-label {
      position: absolute; left: 0; top: 0; width: 64px; height: 64px;
      display: flex; align-items: center; justify-content: center; font-size: 1.05rem;
    }
    .ring-label span { color: var(--text-muted); font-size: 0.8rem; }
    .goal-title { font-weight: 700; font-size: 1.02rem; }
    .week { display: flex; justify-content: space-between; gap: 4px; }
    .day { display: flex; flex-direction: column; align-items: center; gap: 4px; flex: 1; }
    .dot {
      width: 30px; height: 30px; border-radius: 50%; background: var(--surface-2);
      display: flex; align-items: center; justify-content: center; color: var(--on-primary);
    }
    .day.on .dot { background: var(--u2); color: #fff; }
    .day.is-today .dot { box-shadow: 0 0 0 2px var(--bg), 0 0 0 4px var(--text-muted); }
    .day.is-today.on .dot { box-shadow: 0 0 0 2px var(--bg), 0 0 0 4px var(--u2); }
    .day.future { opacity: 0.35; }
    .letter { font-size: 0.75rem; color: var(--text-muted); font-weight: 600; }
    .day.is-today .letter { color: var(--text); }

  `,
})
export class HomePage {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);
  protected readonly name = computed(() => this.auth.me()?.display_name ?? '');
  protected readonly path = signal<Path | null>(null);
  protected readonly stats = signal<Stats | null>(null);
  protected readonly assignments = signal<Assignment[]>([]);

  protected readonly goal = DAILY_GOAL;
  protected readonly ringLength = 2 * Math.PI * 27;
  /** Só contam exercícios completos (pronúncia certa), cada um uma vez por dia. */
  protected readonly todayCount = computed(() => this.stats()?.today_completed ?? 0);
  protected readonly goalRatio = computed(() => Math.min(1, this.todayCount() / DAILY_GOAL));
  protected readonly goalDone = computed(() => this.todayCount() >= DAILY_GOAL);

  /** Semana atual, de segunda a domingo. Os dias que ainda não chegaram ficam apagados. */
  protected readonly week = computed(() => {
    const days = this.stats()?.days ?? [];
    if (!days.length) return [];
    const count = new Map(days.map((d) => [d.date, d.completed]));
    const [y, m, d] = days[days.length - 1].date.split('-').map(Number); // hoje (dia do servidor)
    const today = new Date(Date.UTC(y, m - 1, d));
    const monday = new Date(today);
    monday.setUTCDate(today.getUTCDate() - ((today.getUTCDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => {
      const day = new Date(monday);
      day.setUTCDate(monday.getUTCDate() + i);
      const iso = day.toISOString().slice(0, 10);
      const wd = day.getUTCDay();
      return {
        date: iso, letter: WEEKDAY[wd], full: WEEKDAY_FULL[wd],
        // o visto só aparece nos dias em que o objetivo foi cumprido
        trained: (count.get(iso) ?? 0) >= DAILY_GOAL, today: day.getTime() === today.getTime(), future: day > today,
      };
    });
  });



  protected readonly next = computed(() => {
    const p = this.path();
    if (!p?.next_lesson_id) return null;
    for (const unit of p.units) {
      const lesson = unit.lessons.find((l) => l.lesson_id === p.next_lesson_id);
      if (lesson) {
        const regular = unit.lessons.filter((l) => !l.is_test);
        const done = regular.filter((l) => l.status === 'done').length;
        return { unit, lesson, unitPercent: Math.round((100 * done) / Math.max(1, regular.length)) };
      }
    }
    return null;
  });

  constructor() {
    this.api.get<Path>('/path').then((p) => this.path.set(p)).catch(() => undefined);
    this.api.get<Stats>('/progress').then((s) => this.stats.set(s)).catch(() => undefined);
    this.api.get<Assignment[]>('/assignments')
      .then((a) => this.assignments.set([...a].sort((x, y) => Number(x.completed) - Number(y.completed))))
      .catch(() => undefined);
  }
}
