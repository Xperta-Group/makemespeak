import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Api, Item, LessonComplete, LessonDetail, errorMessage } from '../core/api';
import { Exercise } from '../shared/exercise';
import { Icon } from '../shared/icon';
import { LearnCard } from '../shared/learn-card';

type Step = { kind: 'learn'; symbol: string } | { kind: 'practice'; item: Item };

/**
 * Lição: nas unidades 1 e 2 cada som novo aparece primeiro num cartão (símbolo,
 * exemplo e posição da boca) e depois pratica-se. No fim a lição é fechada
 * na API, que desbloqueia a seguinte.
 */
/** Sons ensinados pela primeira vez na unidade 3 (não se conseguem dizer sozinhos). */
const LATE_SOUNDS = new Set(['ɐ', 'ɨ']);

@Component({
  selector: 'mms-lesson-player',
  imports: [Exercise, LearnCard, Icon],
  template: `
    <div class="screen" [style.--accent]="'var(--u' + (lesson()?.unit?.level ?? 1) + ')'">
      <div class="top">
        <button class="close" (click)="quit()" aria-label="Sair da lição"><mms-icon name="x" [size]="20" /></button>
        <div class="progress-bar grow"><span [style.width.%]="progress()"></span></div>
      </div>

      @if (error()) {
        <div class="card"><strong>Não foi possível abrir a lição.</strong><div class="muted">{{ error() }}</div></div>
        <button class="btn secondary" (click)="quit()">Voltar ao percurso</button>
      } @else if (summary(); as s) {
        <div class="summary">
          <div class="big-badge" [class.fail]="!s.passed">
            <mms-icon [name]="s.passed ? (s.is_test ? 'trophy' : 'star') : 'refresh'" [size]="44" />
          </div>
          <h1 class="screen-title">
            @if (!s.passed) { Quase lá! } @else if (s.unit_completed) { Unidade concluída! } @else { Lição concluída! }
          </h1>
          <div class="score">{{ s.score }}%</div>
          <p class="muted">
            @if (!s.passed) {
              No teste geral precisas de {{ s.pass_mark }}%. Revê as lições e tenta outra vez.
            } @else if (s.unit_completed) {
              Desbloqueaste a unidade seguinte.
            } @else {
              Continua assim!
            }
          </p>
        </div>
        <div class="spacer"></div>
        @if (s.next_lesson_id) {
          <button class="btn" (click)="go(s.next_lesson_id)">Próxima lição</button>
        }
        <button class="btn secondary" (click)="quit()">Voltar ao percurso</button>
      } @else if (lesson(); as l) {
        <div class="muted small">{{ l.is_test ? 'Teste geral da unidade ' + l.unit.level : l.title }}</div>
        @if (current(); as step) {
          @if (step.kind === 'learn') {
            <mms-learn-card [symbol]="step.symbol" (next)="advance()" />
          } @else {
            @if (l.is_test && index() === 0) {
              <p class="muted small">Precisas de {{ l.pass_mark }}% para passar. No teste só há uma tentativa por palavra.</p>
            }
            <mms-exercise [item]="step.item" [allowRetry]="!l.is_test" (done)="advance()" />
          }
        }
        @if (finishing()) { <div class="muted center">A guardar…</div> }
      } @else {
        <div class="muted">A carregar…</div>
      }
    </div>
  `,
  styles: `
    .top { display: flex; align-items: center; gap: 12px; margin: 4px 0 16px; }
    .close { background: none; border: none; color: var(--text-muted); cursor: pointer; padding: 4px; display: flex; }
    .grow { flex: 1; height: 10px; border-radius: 5px; }
    .grow > span { background: var(--accent); transition: width 0.3s; }
    .small { font-size: 0.8rem; margin-bottom: 10px; }
    .summary { display: flex; flex-direction: column; align-items: center; text-align: center; margin-top: 40px; }
    .big-badge {
      width: 112px; height: 112px; border-radius: 32px; background: var(--accent); color: var(--on-unit);
      animation: pop 0.4s ease-out;
      display: flex; align-items: center; justify-content: center; margin-bottom: 16px;
    }
    .big-badge.fail { background: var(--surface-2); color: var(--text); }
    .score { font-size: 3rem; font-weight: 700; }
    @keyframes pop { 0% { transform: scale(0.6); opacity: 0; } 70% { transform: scale(1.08); } 100% { transform: scale(1); opacity: 1; } }
  `,
})
export class LessonPlayerPage {
  private readonly api = inject(Api);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly lesson = signal<LessonDetail | null>(null);
  protected readonly steps = signal<Step[]>([]);
  protected readonly index = signal(0);
  protected readonly summary = signal<LessonComplete | null>(null);
  protected readonly error = signal('');
  protected readonly finishing = signal(false);

  protected readonly current = computed(() => this.steps()[this.index()] ?? null);
  protected readonly progress = computed(() =>
    this.summary() ? 100 : (100 * this.index()) / Math.max(1, this.steps().length));

  constructor() {
    this.route.paramMap.subscribe((pm) => this.load(Number(pm.get('id'))));
  }

  private async load(id: number): Promise<void> {
    this.lesson.set(null);
    this.summary.set(null);
    this.error.set('');
    this.index.set(0);
    try {
      const l = await this.api.get<LessonDetail>(`/lessons/${id}`);
      const steps: Step[] = [];
      const taught = new Set<string>();
      for (const item of l.items) {
        // Apresentar cada som novo antes de o praticar: nas unidades 1 e 2 (vogais e consoantes)
        // e nas vogais reduzidas (ɐ, ɨ), que só aparecem na unidade 3 porque vivem dentro de palavras
        const newSound = l.unit.level <= 2 || LATE_SOUNDS.has(item.target_symbol ?? '');
        if (newSound && !l.is_test && item.target_symbol && !taught.has(item.target_symbol)) {
          taught.add(item.target_symbol);
          steps.push({ kind: 'learn', symbol: item.target_symbol });
        }
        steps.push({ kind: 'practice', item });
      }
      this.steps.set(steps);
      this.lesson.set(l);
      // Retomar onde ficou: numa lição ainda por concluir, salta os exercícios já certos
      if (!l.is_test && !l.completed) {
        const i = steps.findIndex((s) => s.kind === 'practice' && !s.item.done);
        if (i === -1) {
          await this.finish(); // já estavam todos certos: só falta fechar a lição
        } else {
          const prev = steps[i - 1];
          // se o som ainda não foi praticado, mostra primeiro o cartão que o ensina
          const start = prev?.kind === 'learn' && steps[i].kind === 'practice' && prev.symbol === steps[i].item.target_symbol ? i - 1 : i;
          this.index.set(start);
        }
      }
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  protected async advance(): Promise<void> {
    if (this.index() < this.steps().length - 1) {
      this.index.update((i) => i + 1);
      return;
    }
    await this.finish();
  }

  private async finish(): Promise<void> {
    this.finishing.set(true);
    try {
      this.summary.set(await this.api.post<LessonComplete>(`/lessons/${this.lesson()!.lesson_id}/complete`));
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.finishing.set(false);
    }
  }

  protected go(id: number): void {
    this.router.navigate(['/licao', id]);
  }

  protected quit(): void {
    this.router.navigateByUrl('/aulas');
  }
}
