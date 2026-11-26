import { AfterViewChecked, Component, ElementRef, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api, Path, PathLesson, PathUnit } from '../core/api';
import { Icon } from '../shared/icon';

/**
 * Percurso: a sequência de lições comum a todos (ata 3), por unidades —
 * alfabeto fonético → sons difíceis → palavras → frases.
 *
 * Cada lição é um cartão que mostra os sons (ou palavras) que ensina, por isso
 * o percurso parece uma tabela de sons que se vai preenchendo.
 */
@Component({
  selector: 'mms-path',
  imports: [Icon],
  template: `
    <div class="screen">
      <div style="height:16px"></div>
      <h1 class="screen-title">Percurso</h1>
      @if (path(); as p) {
        <p class="subtitle">Fizeste {{ doneCount() }} de {{ totalCount() }} lições</p>

        @for (unit of p.units; track unit.unit_id) {
          <section class="unit" [class.locked]="unit.status === 'locked'" [class.done]="unit.status === 'done'"
                   [style.--accent]="'var(--u' + unit.level + ')'">
            <header>
              <div class="num">
                @if (unit.status === 'done') { <mms-icon name="check" [size]="18" [stroke]="3" /> }
                @else if (unit.status === 'locked') { <mms-icon name="lock" [size]="16" /> }
                @else { {{ unit.level }} }
              </div>
              <div class="grow">
                <div class="unit-title">{{ unit.title }}</div>
                <div class="muted small">{{ unit.description }}</div>
              </div>
              <div class="count muted">{{ unitDone(unit) }}/{{ lessons(unit).length }}</div>
            </header>
            <div class="progress-bar"><span [style.width.%]="unitPercent(unit)"></span></div>

            @if (unit.status === 'locked') {
              <p class="muted small locked-note">Passa no teste da unidade {{ unit.level - 1 }} para desbloquear.</p>
            } @else {
              <div class="grid">
                @for (l of lessons(unit); track l.lesson_id) {
                  <button class="tile" [class]="l.status" [class.next]="l.lesson_id === p.next_lesson_id"
                          [disabled]="l.status === 'locked'" (click)="open(l)"
                          [attr.aria-label]="l.title + ' — ' + label(l)">
                    <div class="preview" [class.ipa]="l.preview_is_ipa" [class.words]="!l.preview_is_ipa">
                      @for (x of l.preview; track $index) { <span>{{ x }}</span> }
                    </div>
                    <div class="foot">
                      <span class="t">{{ l.title }}</span>
                      @switch (l.status) {
                        @case ('done') { <span class="badge ok">{{ l.best_score }}%</span> }
                        @case ('locked') { <mms-icon name="lock" [size]="14" /> }
                        @default {
                          @if (l.best_score !== null) { <span class="badge go">Repetir · {{ l.best_score }}%</span> }
                          @else if (l.items_done > 0) { <span class="badge go">{{ l.items_done }}/{{ l.item_count }}</span> }
                          @else if (l.lesson_id === p.next_lesson_id) { <span class="badge go">Começar</span> }
                        }
                      }
                    </div>
                  </button>
                }
              </div>

              @if (test(unit); as t) {
                <button class="test" [class.passed]="t.status === 'done'" (click)="open(t)">
                  <mms-icon name="trophy" [size]="24" />
                  <div class="grow">
                    <div class="t">Teste geral da unidade {{ unit.level }}</div>
                    <div class="small">
                      @if (t.status === 'done') { Passaste com {{ t.best_score }}% }
                      @else { Precisas de 80%. Se já sabes estes sons, faz o teste e salta a unidade. }
                    </div>
                  </div>
                  <mms-icon name="chevron-right" [size]="18" />
                </button>
              }
            }
          </section>
        }
      } @else {
        <div class="card muted">A carregar o percurso…</div>
      }
    </div>
  `,
  styles: `
    .small { font-size: 0.78rem; }
    .grow { flex: 1; min-width: 0; }
    .unit { margin-bottom: 30px; }
    header { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
    .num {
      width: 42px; height: 42px; border-radius: 14px; flex-shrink: 0;
      background: var(--accent); color: var(--on-unit);
      display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 1.15rem;
    }
    .unit.locked .num { background: var(--surface-2); color: var(--text-muted); }
    .unit.locked { opacity: 0.55; }
    .unit-title { font-weight: 700; font-size: 1.15rem; }
    .count { font-size: 0.85rem; font-weight: 600; font-variant-numeric: tabular-nums; }
    .locked-note { margin: 10px 0 0; }

    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; margin-top: 14px; }
    @media (min-width: 1024px) { .grid { grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 14px; } }
    .tile {
      display: flex; flex-direction: column; justify-content: space-between; gap: 10px;
      min-height: 120px; padding: 14px; border-radius: 18px; text-align: left; cursor: pointer;
      background: var(--surface); color: var(--text); border: 2px solid transparent; font: inherit;
    }
    .tile.done { border-color: color-mix(in srgb, var(--accent) 55%, transparent); }
    .tile.next {
      background: var(--accent); color: var(--on-unit);
      box-shadow: 0 5px 0 color-mix(in srgb, var(--accent) 55%, black);
    }
    .tile.locked { opacity: 0.45; cursor: default; }
    .tile:active:not(:disabled) { transform: translateY(3px); box-shadow: none; }
    .preview { display: flex; flex-wrap: wrap; gap: 2px 10px; align-items: baseline; color: var(--accent); }
    .tile.next .preview, .tile.locked .preview { color: inherit; }
    .preview.ipa span { font-size: 1.85rem; font-weight: 700; line-height: 1.1; }
    .preview.words span { font-size: 1rem; font-weight: 700; }
    .foot { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    .foot .t { font-size: 0.8rem; font-weight: 600; }
    .badge { font-size: 0.72rem; font-weight: 700; padding: 3px 9px; border-radius: 999px; white-space: nowrap; }
    .badge.ok { background: var(--ok-bg); color: var(--ok); }
    .badge.go { background: var(--on-unit); color: var(--accent); }

    .test {
      display: flex; align-items: center; gap: 12px; width: 100%; margin-top: 10px; padding: 14px 16px;
      border-radius: 18px; border: 2px dashed color-mix(in srgb, var(--accent) 60%, transparent);
      background: transparent; color: var(--text); font: inherit; text-align: left; cursor: pointer;
    }
    .test > mms-icon:first-child { color: var(--accent); }
    .test .t { font-weight: 700; font-size: 0.95rem; }
    .test .small { color: var(--text-muted); }
    .test.passed { border-style: solid; border-color: var(--ok); }
    .test.passed > mms-icon:first-child { color: var(--ok); }
  `,
})
export class PathPage implements AfterViewChecked {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly path = signal<Path | null>(null);
  private scrolled = false;

  protected readonly totalCount = computed(() =>
    this.path()?.units.reduce((n, u) => n + u.lessons.filter((l) => !l.is_test).length, 0) ?? 0);
  protected readonly doneCount = computed(() =>
    this.path()?.units.reduce((n, u) => n + u.lessons.filter((l) => !l.is_test && l.status === 'done').length, 0) ?? 0);

  constructor() {
    this.api.get<Path>('/path').then((p) => this.path.set(p)).catch(() => undefined);
  }

  protected lessons(u: PathUnit): PathLesson[] {
    return u.lessons.filter((l) => !l.is_test);
  }

  protected test(u: PathUnit): PathLesson | undefined {
    return u.lessons.find((l) => l.is_test);
  }

  protected unitDone(u: PathUnit): number {
    return this.lessons(u).filter((l) => l.status === 'done').length;
  }

  protected unitPercent(u: PathUnit): number {
    return u.status === 'done' ? 100 : Math.round((100 * this.unitDone(u)) / Math.max(1, this.lessons(u).length));
  }

  protected label(l: PathLesson): string {
    if (l.status === 'available' && l.best_score !== null) return `por passar, melhor nota ${l.best_score}%, precisas de 80%`;
    if (l.status === 'available' && l.items_done > 0) return `em curso, ${l.items_done} de ${l.item_count} exercícios feitos`;
    return { done: 'concluída', available: 'disponível', locked: 'bloqueada' }[l.status];
  }

  protected open(l: PathLesson): void {
    if (l.status !== 'locked') this.router.navigate(['/licao', l.lesson_id]);
  }

  ngAfterViewChecked(): void {
    // Ao abrir, mostra logo a próxima lição
    if (this.scrolled || !this.path()) return;
    const next = this.host.nativeElement.querySelector('.tile.next') as HTMLElement | null;
    if (next) {
      next.scrollIntoView({ block: 'center' });
      this.scrolled = true;
    }
  }
}
