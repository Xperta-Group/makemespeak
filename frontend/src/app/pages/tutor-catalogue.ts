import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, Item, TutorDashboard, errorMessage } from '../core/api';
import { soundInfo } from '../core/phonetics';
import { speak, speakSound } from '../core/speech';
import { Icon } from '../shared/icon';

const UNITS = ['', 'Alfabeto fonético', 'Sons difíceis', 'Palavras', 'Frases'];

type Filter = 'all' | 'sound' | 'word' | 'sentence';

interface Group {
  key: string;
  unit: number;
  lesson: string;
  items: Item[];
}

/**
 * Modo tutor · Catálogo: todos os exercícios que se podem atribuir aos alunos.
 * O tutor escolhe um ou mais exercícios e depois os alunos a quem os quer dar.
 */
@Component({
  selector: 'mms-tutor-catalogue',
  imports: [FormsModule, Icon],
  template: `
    <div class="screen">
      <div style="height:16px"></div>
      <h1 class="screen-title" style="margin-bottom:8px">Catálogo</h1>
      <p class="subtitle">Todos os exercícios que podes dar aos teus alunos. Escolhe os que quiseres e carrega em "Atribuir".</p>

      @if (message()) {
        <p class="note" role="status"><mms-icon name="check" [size]="16" /> {{ message() }}</p>
      }
      <input class="field" type="search" placeholder="Pesquisar palavra ou frase" aria-label="Pesquisar exercícios"
             [ngModel]="query()" (ngModelChange)="query.set($event)" />
      <div class="segmented" role="tablist" aria-label="Tipo de exercício">
        @for (f of filters; track f.id) {
          <button type="button" role="tab" [class.active]="filter() === f.id" [attr.aria-selected]="filter() === f.id"
                  (click)="filter.set(f.id)">{{ f.label }}</button>
        }
      </div>

      @if (items() === null) {
        <p class="empty muted">A carregar…</p>
      } @else {
        @for (g of groups(); track g.key) {
          <h2 class="section-title">Unidade {{ g.unit }} · {{ g.lesson }}</h2>
          <div class="list">
            @for (it of g.items; track it.contentitem_id) {
              <div class="item" [class.on]="chosen().has(it.contentitem_id)">
                <label class="pick">
                  <input type="checkbox" [checked]="chosen().has(it.contentitem_id)" (change)="toggle(it.contentitem_id)" />
                  <span class="text">
                    <strong>{{ it.text }}</strong>
                    <span class="muted ipa">{{ it.expected_ipa }}</span>
                  </span>
                </label>
                <span class="kind">{{ kindLabel(it) }}</span>
                <button type="button" class="listen" (click)="listen(it)" [attr.aria-label]="'Ouvir ' + it.text">
                  <mms-icon name="speaker" [size]="18" />
                </button>
              </div>
            }
          </div>
        } @empty {
          <p class="empty muted">Nenhum exercício encontrado.</p>
        }
      }

      @if (chosen().size) {
        <div class="actions">
          <button type="button" class="btn secondary" (click)="clear()">Limpar</button>
          <button type="button" class="btn" (click)="openSheet()">Atribuir {{ chosen().size }}</button>
        </div>
      }
    </div>

    @if (sheet()) {
      <div class="sheet-backdrop" (click)="sheet.set(false)"></div>
      <div class="sheet" role="dialog" aria-label="Escolher alunos">
        <div class="sheet-title">Atribuir {{ chosen().size }} {{ chosen().size === 1 ? 'exercício' : 'exercícios' }} a…</div>
        @if (students(); as list) {
          @for (s of list; track s.learner_id) {
            <label class="pick student">
              <input type="checkbox" [checked]="targets().has(s.learner_id)" (change)="toggleTarget(s.learner_id)" />
              <span class="grow"><strong>{{ s.name }}</strong> <span class="muted small">Unidade {{ s.level }}</span></span>
            </label>
          } @empty {
            <p class="muted center">Ainda não tens alunos. Partilha o teu código (no Painel) para que te enviem um pedido.</p>
          }
        }
        @if (error()) { <p class="form-error">{{ error() }}</p> }
        <button type="button" class="btn" [disabled]="!targets().size || busy()" (click)="assign()">
          {{ busy() ? 'A atribuir…' : 'Atribuir' }}
        </button>
      </div>
    }
  `,
  styles: `
    .segmented button { font-size: 0.85rem; }
    .list { display: flex; flex-direction: column; gap: 6px; }
    .item {
      display: flex; align-items: center; gap: 8px; padding: 6px 8px 6px 4px;
      background: var(--surface); border-radius: 14px; border: 2px solid transparent;
    }
    .item.on { border-color: var(--u1); }
    .pick { display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0; padding: 8px; cursor: pointer; }
    .pick input { width: 20px; height: 20px; flex-shrink: 0; accent-color: var(--u1); }
    .text { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; min-width: 0; }
    .kind { font-size: 0.7rem; color: var(--text-muted); background: var(--surface-2); padding: 3px 8px; border-radius: 8px; flex-shrink: 0; }
    .listen {
      width: 38px; height: 38px; border-radius: 50%; border: none; flex-shrink: 0; cursor: pointer;
      background: var(--surface-2); color: var(--text); display: flex; align-items: center; justify-content: center;
    }
    .empty { flex: 1; display: flex; align-items: center; justify-content: center; text-align: center; margin: 32px 0 64px; }
    .note {
      display: flex; align-items: center; gap: 8px; margin: 0 0 12px; padding: 10px 14px; border-radius: 12px;
      color: var(--u3); background: color-mix(in srgb, var(--u3) 14%, transparent); font-size: 0.9rem; font-weight: 600;
    }

    /* Barra com os botões, sempre visível no fundo enquanto há exercícios escolhidos */
    .actions {
      position: sticky; bottom: 0; display: grid; grid-template-columns: 1fr 2fr; gap: 10px;
      margin: 16px -20px -24px; padding: 12px 20px 16px; background: var(--bg); border-top: 1px solid var(--border);
    }
    .actions .btn { margin: 0; }

    .sheet-backdrop { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.5); z-index: 20; }
    .sheet {
      position: fixed; left: 50%; bottom: 0; transform: translateX(-50%); z-index: 21;
      width: min(100%, 560px); max-height: 80%; overflow-y: auto;
      background: var(--bg); border-radius: 20px 20px 0 0; padding: 20px 20px calc(16px + var(--safe-bottom));
      display: flex; flex-direction: column; gap: 4px;
    }
    @media (min-width: 1024px) {
      .sheet { bottom: auto; top: 50%; transform: translate(-50%, -50%); border-radius: 20px; }
    }
    .sheet-title { font-weight: 700; margin-bottom: 8px; }
    .student { border-bottom: 1px solid var(--border); padding: 12px 2px; }
    .grow { flex: 1; }
    .small { font-size: 0.75rem; margin-left: 8px; }
    .sheet .btn { margin-top: 12px; }
  `,
})
export class TutorCataloguePage {
  private readonly api = inject(Api);

  protected readonly filters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'Todos' },
    { id: 'sound', label: 'Sons' },
    { id: 'word', label: 'Palavras' },
    { id: 'sentence', label: 'Frases' },
  ];

  protected readonly items = signal<Item[] | null>(null);
  protected readonly query = signal('');
  protected readonly filter = signal<Filter>('all');
  protected readonly chosen = signal(new Set<number>());
  protected readonly sheet = signal(false);
  protected readonly students = signal<TutorDashboard['students'] | null>(null);
  protected readonly targets = signal(new Set<number>());
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');

  /** Exercícios filtrados e agrupados por unidade e lição, pela ordem do percurso. */
  protected readonly groups = computed<Group[]>(() => {
    const q = this.normalize(this.query());
    const f = this.filter();
    const out: Group[] = [];
    for (const it of this.items() ?? []) {
      if (f === 'sound' && it.content_type !== 'IPA_SYMBOL' && it.content_type !== 'LETTER') continue;
      if (f === 'word' && it.content_type !== 'WORD') continue;
      if (f === 'sentence' && it.content_type !== 'SENTENCE') continue;
      if (q && !this.normalize(it.text).includes(q) && !it.expected_ipa.includes(this.query().trim())) continue;
      const lesson = it.lesson_title ?? UNITS[it.learning_level] ?? 'Outros';
      const key = `${it.learning_level}|${lesson}`;
      let g = out.find((x) => x.key === key);
      if (!g) out.push((g = { key, unit: it.learning_level, lesson, items: [] }));
      g.items.push(it);
    }
    return out;
  });

  constructor() {
    this.api.get<Item[]>('/content').then((c) => this.items.set(c)).catch(() => this.items.set([]));
  }

  protected kindLabel(it: Item): string {
    return it.content_type === 'WORD' ? 'Palavra' : it.content_type === 'SENTENCE' ? 'Frase' : 'Som';
  }

  protected listen(it: Item): void {
    const sound = it.content_type === 'IPA_SYMBOL' ? soundInfo(it.target_symbol ?? it.text) : undefined;
    if (sound) speakSound(sound);
    else speak(it.text);
  }

  protected toggle(id: number): void {
    this.message.set('');
    this.chosen.update((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  }

  protected clear(): void {
    this.chosen.set(new Set());
  }

  protected openSheet(): void {
    this.error.set('');
    this.targets.set(new Set());
    this.sheet.set(true);
    this.api.get<TutorDashboard>('/tutor').then((d) => this.students.set(d.students))
      .catch((e) => this.error.set(errorMessage(e)));
  }

  protected toggleTarget(id: number): void {
    this.targets.update((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  }

  protected async assign(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    const ids = [...this.chosen()];
    try {
      for (const learner of this.targets()) {
        await this.api.post(`/tutor/students/${learner}/assignments`, { contentitem_ids: ids });
      }
      const n = this.targets().size;
      this.message.set(`${ids.length === 1 ? 'Exercício atribuído' : `${ids.length} exercícios atribuídos`} a ${n} ${n === 1 ? 'aluno' : 'alunos'}.`);
      this.sheet.set(false);
      this.chosen.set(new Set());
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  private normalize(s: string): string {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  }
}
