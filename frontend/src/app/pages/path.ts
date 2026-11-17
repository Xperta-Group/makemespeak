import { AfterViewChecked, Component, ElementRef, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api, Path, PathLesson } from '../core/api';
import { Icon } from '../shared/icon';

/**
 * Percurso (estilo Duolingo): a sequência de lições comum a todos (ata 3),
 * organizada por unidades — alfabeto fonético → sons difíceis → palavras → frases.
 */
@Component({
  selector: 'mms-path',
  imports: [Icon],
  template: `
    <div class="screen">
      <div style="height:16px"></div>
      <h1 class="screen-title">Percurso</h1>

      @if (path(); as p) {
        @for (unit of p.units; track unit.unit_id) {
          <section class="unit" [class.locked]="unit.status === 'locked'">
            <div class="banner" [class.done]="unit.status === 'done'">
              <div class="muted small">Unidade {{ unit.level }}</div>
              <div class="unit-title">{{ unit.title }}</div>
              <div class="small desc">{{ unit.description }}</div>
            </div>

            <div class="nodes">
              @for (l of unit.lessons; track l.lesson_id; let i = $index) {
                <div class="node-wrap" [style.transform]="'translateX(' + offset(i) + 'px)'">
                  <button class="node" [class]="l.status" [class.test]="l.is_test"
                          [class.next]="l.lesson_id === p.next_lesson_id"
                          [disabled]="l.status === 'locked'" (click)="open(l)"
                          [attr.aria-label]="l.title + ' — ' + label(l)">
                    @if (l.status === 'locked') {
                      <mms-icon name="lock" [size]="24" />
                    } @else if (l.is_test) {
                      <mms-icon name="trophy" [size]="28" />
                    } @else if (l.status === 'done') {
                      <mms-icon name="check" [size]="28" [stroke]="3" />
                    } @else {
                      <mms-icon name="star" [size]="26" />
                    }
                  </button>
                  <div class="node-label">
                    {{ l.title }}
                    @if (l.best_score !== null) { <span class="muted">· {{ l.best_score }}%</span> }
                  </div>
                </div>
              }
            </div>
            @if (unit.status === 'current') {
              <p class="muted small center skip">Já sabes isto? Faz o teste geral para saltar a unidade.</p>
            }
          </section>
        }
      } @else {
        <div class="card muted">A carregar o percurso…</div>
      }
    </div>
  `,
  styles: `
    .small { font-size: 0.75rem; }
    .unit { margin-bottom: 28px; }
    .unit.locked { opacity: 0.6; }
    .banner { background: var(--primary); color: var(--on-primary); border-radius: 16px; padding: 14px 16px; }
    .banner .muted { color: inherit; opacity: 0.7; }
    .banner.done { background: var(--ok); color: #fff; }
    .unit.locked .banner { background: var(--surface-2); color: var(--text); }
    .unit-title { font-size: 1.15rem; font-weight: 700; }
    .desc { opacity: 0.85; margin-top: 2px; }
    .nodes { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 20px 0 4px; }
    .node-wrap { display: flex; flex-direction: column; align-items: center; gap: 6px; width: 140px; }
    .node {
      width: 68px; height: 68px; border-radius: 50%; border: none; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      background: var(--surface-2); color: var(--text-muted);
      box-shadow: 0 5px 0 color-mix(in srgb, var(--surface-2) 60%, black);
    }
    .node.available { background: var(--primary); color: var(--on-primary); box-shadow: 0 5px 0 color-mix(in srgb, var(--primary) 60%, black); }
    .node.done { background: var(--ok); color: #fff; box-shadow: 0 5px 0 color-mix(in srgb, var(--ok) 60%, black); }
    .node.test { border-radius: 20px; }
    .node.next { animation: bounce 1.6s ease-in-out infinite; outline: 4px solid color-mix(in srgb, var(--primary) 35%, transparent); outline-offset: 4px; }
    .node:active:not(:disabled) { transform: translateY(3px); box-shadow: none; }
    .node:disabled { cursor: default; }
    @keyframes bounce { 50% { transform: translateY(-4px); } }
    .node-label { font-size: 0.75rem; text-align: center; font-weight: 600; }
    .skip { margin-top: 6px; }
  `,
})
export class PathPage implements AfterViewChecked {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly path = signal<Path | null>(null);
  private scrolled = false;

  constructor() {
    this.api.get<Path>('/path').then((p) => this.path.set(p)).catch(() => undefined);
  }

  /** Caminho em ziguezague, como no Duolingo. */
  protected offset(i: number): number {
    return [0, 44, 66, 44, 0, -44, -66, -44][i % 8];
  }

  protected label(l: PathLesson): string {
    return { done: 'concluída', available: 'disponível', locked: 'bloqueada' }[l.status];
  }

  protected open(l: PathLesson): void {
    if (l.status !== 'locked') this.router.navigate(['/licao', l.lesson_id]);
  }

  ngAfterViewChecked(): void {
    // Ao abrir, mostra logo a próxima lição
    if (this.scrolled || !this.path()) return;
    const next = this.host.nativeElement.querySelector('.node.next') as HTMLElement | null;
    if (next) {
      next.scrollIntoView({ block: 'center' });
      this.scrolled = true;
    }
  }
}
