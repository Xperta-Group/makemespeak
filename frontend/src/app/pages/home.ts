import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, Assignment, Path, Stats } from '../core/api';
import { AuthService } from '../core/auth.service';
import { Icon } from '../shared/icon';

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
            {{ n.lesson.status === 'available' && n.unitPercent === 0 ? 'Começar' : 'Continuar' }}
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
              @if (a.completed) { Feito, melhor nota {{ a.best_score }}% } @else { Por fazer }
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
  `,
})
export class HomePage {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);
  protected readonly name = computed(() => this.auth.me()?.display_name ?? '');
  protected readonly path = signal<Path | null>(null);
  protected readonly stats = signal<Stats | null>(null);
  protected readonly assignments = signal<Assignment[]>([]);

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
