import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, Assignment, Path } from '../core/api';
import { AuthService } from '../core/auth.service';
import { Icon } from '../shared/icon';

/** 03 · Início (aprendiz): continuar o percurso e exercícios do tutor. */
@Component({
  selector: 'mms-home',
  imports: [RouterLink, Icon],
  template: `
    <div class="screen">
      <div style="height:24px"></div>
      <h1 class="screen-title">Olá, {{ name() }}!</h1>
      <p class="subtitle">Vamos treinar a tua pronúncia em português.</p>

      @if (path(); as p) {
        @if (next(); as n) {
          <a class="card continue" [routerLink]="['/licao', n.lesson.lesson_id]">
            <div class="badge"><mms-icon [name]="n.lesson.is_test ? 'trophy' : 'book'" [size]="26" /></div>
            <div class="grow">
              <div class="muted">Unidade {{ n.unit.level }} · {{ n.unit.title }}</div>
              <div class="title">{{ n.lesson.title }}</div>
              <div class="progress-bar" style="margin-top:8px"><span [style.width.%]="n.unitPercent"></span></div>
            </div>
          </a>
          <a class="btn" [routerLink]="['/licao', n.lesson.lesson_id]">Continuar</a>
        } @else {
          <div class="card center"><strong>Concluíste o percurso todo!</strong><div class="muted">Podes repetir qualquer lição no Percurso.</div></div>
        }
      } @else {
        <div class="card muted">A carregar…</div>
      }

      @if (assignments().length) {
        <h2 class="section-title">Atribuído pelo teu tutor</h2>
        @for (a of assignments(); track a.assignment_id) {
          <a class="row-card" [routerLink]="['/tarefa', a.assignment_id]">
            <div class="grow">
              <div class="title">{{ a.item.text }}</div>
              <div class="muted">
                @if (a.completed) { Feito · melhor nota {{ a.best_score }}% } @else { Por fazer }
              </div>
            </div>
            @if (a.completed) { <mms-icon name="check" [size]="18" /> } @else { <mms-icon name="chevron-right" [size]="18" /> }
          </a>
        }
      }
    </div>
  `,
  styles: `
    .continue { display: flex; gap: 14px; align-items: center; color: inherit; text-decoration: none; }
    .badge {
      width: 56px; height: 56px; border-radius: 16px; background: var(--primary); color: var(--on-primary);
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .grow { flex: 1; }
    .title { font-weight: 700; font-size: 1.05rem; }
  `,
})
export class HomePage {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);
  protected readonly name = computed(() => this.auth.me()?.display_name ?? '');
  protected readonly path = signal<Path | null>(null);
  protected readonly assignments = signal<Assignment[]>([]);

  protected readonly next = computed(() => {
    const p = this.path();
    if (!p?.next_lesson_id) return null;
    for (const unit of p.units) {
      const lesson = unit.lessons.find((l) => l.lesson_id === p.next_lesson_id);
      if (lesson) {
        const done = unit.lessons.filter((l) => l.status === 'done').length;
        return { unit, lesson, unitPercent: Math.round((100 * done) / unit.lessons.length) };
      }
    }
    return null;
  });

  constructor() {
    this.api.get<Path>('/path').then((p) => this.path.set(p)).catch(() => undefined);
    this.api.get<Assignment[]>('/assignments')
      .then((a) => this.assignments.set([...a].sort((x, y) => Number(x.completed) - Number(y.completed))))
      .catch(() => undefined);
  }
}
