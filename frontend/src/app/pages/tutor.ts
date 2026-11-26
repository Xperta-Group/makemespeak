import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api, Assignment, Item, StudentDetail, TutorDashboard, errorMessage } from '../core/api';
import { BackButton } from '../shared/back-button';
import { Icon } from '../shared/icon';

const UNITS = ['', 'Vogais', 'Consoantes', 'Palavras', 'Frases'];

/** 12 · Painel do tutor: código, pedidos pendentes e alunos. */
@Component({
  selector: 'mms-tutor-dashboard',
  imports: [RouterLink, Icon],
  template: `
    <div class="screen">
      <div style="height:16px"></div>
      <h1 class="screen-title" style="margin-bottom:20px">Tutor</h1>
      @if (data(); as d) {
        <div class="card code">
          <div><div class="muted">O teu código</div><div class="value">{{ d.tutor_code }}</div></div>
          <button class="copy" (click)="copy(d.tutor_code)">{{ copied() ? 'Copiado' : 'Copiar' }}</button>
        </div>
        <button class="btn" (click)="share(d.tutor_code)"><mms-icon name="share" [size]="18" /> Convidar aluno</button>

        @if (d.pending.length) {
          <h2 class="section-title">Pendentes ({{ d.pending.length }})</h2>
          @for (p of d.pending; track p.association_id) {
            <div class="row-card">
              <div class="grow title">{{ p.name }}</div>
              <button class="round ok" (click)="resolve(p.association_id, 'approve')" aria-label="Aprovar"><mms-icon name="check" [size]="16" [stroke]="3" /></button>
              <button class="round" (click)="resolve(p.association_id, 'block')" aria-label="Recusar e bloquear"><mms-icon name="x" [size]="16" [stroke]="3" /></button>
            </div>
          }
        }

        <h2 class="section-title">Os meus alunos</h2>
        @for (s of d.students; track s.learner_id) {
          <a class="row-card" [routerLink]="['/tutor/aluno', s.learner_id]">
            <div class="grow"><div class="title">{{ s.name }}</div><div class="muted">Unidade {{ s.level }} · {{ units[s.level] }}</div></div>
            <strong>{{ s.average !== null ? s.average + '%' : '—' }}</strong>
          </a>
        } @empty {
          <div class="card muted">Ainda não tens alunos. Partilha o teu código para que te enviem um pedido.</div>
        }
      } @else if (error()) {
        <div class="card form-error">{{ error() }}</div>
      }
    </div>
  `,
  styles: `
    .code { display: flex; justify-content: space-between; align-items: center; }
    .value { font-size: 1.5rem; font-weight: 700; letter-spacing: 0.08em; }
    .copy { border: none; border-radius: 8px; padding: 8px 12px; background: var(--surface-2); color: var(--text); font: inherit; font-size: 0.8rem; cursor: pointer; }
    .round {
      width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--border); cursor: pointer;
      background: transparent; color: var(--text); display: flex; align-items: center; justify-content: center;
    }
    .round.ok { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  `,
})
export class TutorDashboardPage {
  private readonly api = inject(Api);
  protected readonly units = UNITS;
  protected readonly data = signal<TutorDashboard | null>(null);
  protected readonly copied = signal(false);
  protected readonly error = signal('');

  constructor() {
    this.load();
  }

  private load(): void {
    this.api.get<TutorDashboard>('/tutor').then((d) => this.data.set(d)).catch((e) => this.error.set(errorMessage(e)));
  }

  protected copy(code: string): void {
    navigator.clipboard?.writeText(code).catch(() => undefined);
    this.copied.set(true);
  }

  protected share(code: string): void {
    const text = `Associa-te a mim no MakeMeSpeak: no Perfil → Os meus tutores, usa o código ${code}`;
    if (navigator.share) navigator.share({ title: 'MakeMeSpeak', text }).catch(() => undefined);
    else this.copy(text);
  }

  protected async resolve(id: number, action: 'approve' | 'block'): Promise<void> {
    await this.api.post(`/tutor/requests/${id}/${action}`);
    this.load();
  }
}

/** 13 · Detalhe do aluno: estatísticas, exercícios atribuídos e ações do tutor. */
@Component({
  selector: 'mms-student-detail',
  imports: [Icon, BackButton, FormsModule],
  host: { '(document:keydown.escape)': 'askUnlock.set(false)' },
  template: `
    <div class="screen">
      <mms-back fallback="/tutor" />
      @if (s(); as st) {
        <h1 class="screen-title">{{ st.name }}</h1>
        <p class="subtitle">Unidade {{ st.level }} · {{ st.unit_title }}</p>

        <div class="card">
          <div class="title">{{ st.stats.total_attempts }} tentativas · média de {{ st.stats.average ?? '—' }}{{ st.stats.average !== null ? '%' : '' }}</div>
          @if (st.stats.weak_sounds.length) {
            <div class="muted">Sons mais fracos:
              @for (w of st.stats.weak_sounds.slice(0, 3); track w.sound) { <span class="ipa">/{{ w.sound }}/ </span> }
            </div>
          }
        </div>

        @if (showAttempts()) {
          @for (r of st.stats.recent; track $index) {
            <div class="row-card"><div class="grow title">{{ r.text }}</div><strong>{{ r.score }}%</strong></div>
          } @empty { <div class="card muted">Sem tentativas.</div> }
        }
        <button class="btn secondary" (click)="showAttempts.set(!showAttempts())">{{ showAttempts() ? 'Esconder tentativas' : 'Ver tentativas' }}</button>
        <button class="btn" (click)="picking.set(true)">Atribuir exercícios</button>
        <button class="btn secondary" [disabled]="st.level >= 4" (click)="askUnlock.set(true)">Desbloquear unidade seguinte</button>
        @if (message()) { <p class="muted center">{{ message() }}</p> }

        <h2 class="section-title">Exercícios atribuídos</h2>
        @for (a of st.assignments; track a.assignment_id) {
          <div class="row-card">
            <div class="grow"><div class="title">{{ a.item.text }}</div>
              <div class="muted">@if (a.completed) { Feito · {{ a.best_score }}% } @else if (a.best_score !== null) { Em curso · {{ a.best_score }}% (precisa de 80%) } @else { Por fazer }</div></div>
            <button class="icon-btn" (click)="unassign(a)" aria-label="Retirar exercício"><mms-icon name="trash" [size]="18" /></button>
          </div>
        } @empty { <div class="card muted">Nenhum ainda.</div> }

        <div class="spacer"></div>
        <button class="btn secondary danger" (click)="remove()">{{ confirmRemove() ? 'Toca outra vez para confirmar' : 'Remover aluno' }}</button>
      }

      @if (askUnlock() && s(); as st) {
        <div class="dialog-backdrop" (click)="askUnlock.set(false)"></div>
        <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="unlock-title" aria-describedby="unlock-text">
          <div class="dialog-icon"><mms-icon name="lock" [size]="26" /></div>
          <h2 id="unlock-title" class="dialog-title">Desbloquear a Unidade {{ st.level + 1 }}?</h2>
          <p id="unlock-text" class="muted">
            {{ st.name }} vai passar para a Unidade {{ st.level + 1 }} ({{ unitName(st.level + 1) }}) sem fazer o teste
            da Unidade {{ st.level }}.
          </p>
          <div class="dialog-actions">
            <button class="btn secondary" type="button" (click)="askUnlock.set(false)">Cancelar</button>
            <button class="btn" type="button" (click)="confirmUnlock()">Desbloquear</button>
          </div>
        </div>
      }

      @if (picking()) {
        <div class="sheet-backdrop" (click)="picking.set(false)"></div>
        <div class="sheet">
          <div class="sheet-title">Escolher exercícios</div>
          <input class="field" placeholder="Pesquisar palavra ou frase" [(ngModel)]="query" (ngModelChange)="search()" />
          <div class="list">
            @for (it of content(); track it.contentitem_id) {
              <label class="pick">
                <input type="checkbox" [checked]="chosen().has(it.contentitem_id)" (change)="toggle(it.contentitem_id)" />
                <span class="grow"><strong>{{ it.text }}</strong> <span class="muted ipa">{{ it.expected_ipa }}</span>
                  <span class="muted small">Unidade {{ it.learning_level }} · {{ it.lesson_title }}</span></span>
              </label>
            }
          </div>
          <button class="btn" [disabled]="!chosen().size" (click)="assign()">Atribuir {{ chosen().size || '' }}</button>
        </div>
      }
    </div>
  `,
  styles: `
    .title { font-weight: 700; }
    .icon-btn { background: none; border: none; color: var(--text-muted); cursor: pointer; padding: 4px; }
    .danger { color: var(--error); }
    .sheet-backdrop { position: absolute; inset: 0; background: rgba(0, 0, 0, 0.5); z-index: 20; }
    /* Janela de confirmação (ao centro do ecrã) */
    .dialog-backdrop { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.55); z-index: 30; }
    .dialog {
      position: fixed; z-index: 31; left: 50%; top: 50%; transform: translate(-50%, -50%);
      width: min(calc(100% - 40px), 400px); padding: 24px 20px 20px; border-radius: 22px;
      background: var(--surface); text-align: center; box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
      animation: pop 0.15s ease-out;
    }
    @keyframes pop { from { opacity: 0; transform: translate(-50%, -48%) scale(0.96); } }
    .dialog-icon {
      width: 56px; height: 56px; margin: 0 auto 12px; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      background: color-mix(in srgb, var(--primary) 18%, transparent); color: var(--primary);
    }
    .dialog-title { font-size: 1.15rem; font-weight: 700; margin: 0 0 8px; }
    .dialog p { margin: 0 0 20px; font-size: 0.92rem; }
    .dialog-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .dialog-actions .btn { margin: 0; }
    .sheet {
      position: absolute; left: 0; right: 0; bottom: 0; z-index: 21; max-height: 80%;
      background: var(--bg); border-radius: 20px 20px 0 0; padding: 16px 20px calc(16px + var(--safe-bottom));
      display: flex; flex-direction: column;
    }
    .sheet-title { font-weight: 700; margin-bottom: 12px; }
    .list { overflow-y: auto; flex: 1; margin-bottom: 10px; }
    .pick { display: flex; gap: 10px; align-items: flex-start; padding: 10px 2px; border-bottom: 1px solid var(--border); }
    .pick input { width: 18px; height: 18px; margin-top: 2px; accent-color: var(--primary); }
    .grow { flex: 1; }
    .small { display: block; font-size: 0.7rem; }
  `,
})
export class StudentDetailPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  protected readonly s = signal<StudentDetail | null>(null);
  protected readonly showAttempts = signal(false);
  protected readonly picking = signal(false);
  protected readonly content = signal<Item[]>([]);
  protected readonly chosen = signal(new Set<number>());
  protected readonly message = signal('');
  protected readonly confirmRemove = signal(false);
  protected query = '';
  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.load();
    this.search();
  }

  private load(): void {
    this.api.get<StudentDetail>(`/tutor/students/${this.id}`).then((s) => this.s.set(s))
      .catch(() => this.router.navigateByUrl('/tutor'));
  }

  protected search(): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.api.get<Item[]>(`/content?q=${encodeURIComponent(this.query)}`).then((c) => this.content.set(c));
    }, 200);
  }

  protected toggle(id: number): void {
    this.chosen.update((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  }

  protected async assign(): Promise<void> {
    await this.api.post(`/tutor/students/${this.id}/assignments`, { contentitem_ids: [...this.chosen()] });
    this.picking.set(false);
    this.chosen.set(new Set());
    this.load();
  }

  protected async unassign(a: Assignment): Promise<void> {
    await this.api.delete(`/tutor/assignments/${a.assignment_id}`);
    this.load();
  }

  protected readonly askUnlock = signal(false);

  protected unitName(level: number): string {
    return UNITS[level] ?? '';
  }

  protected confirmUnlock(): void {
    this.askUnlock.set(false);
    this.unlock();
  }

  protected async unlock(): Promise<void> {
    try {
      const r = await this.api.post<{ level: number }>(`/tutor/students/${this.id}/unlock-next`);
      this.message.set(`Unidade ${r.level} desbloqueada.`);
      this.load();
    } catch (e) {
      this.message.set(errorMessage(e));
    }
  }

  protected async remove(): Promise<void> {
    if (!this.confirmRemove()) {
      this.confirmRemove.set(true);
      return;
    }
    await this.api.post(`/tutor/students/${this.id}/remove`);
    this.router.navigateByUrl('/tutor');
  }
}

/** Exercícios atribuídos (item "Exercícios" da barra no modo tutor). */
@Component({
  selector: 'mms-tutor-exercises',
  imports: [RouterLink],
  template: `
    <div class="screen">
      <div style="height:16px"></div>
      <h1 class="screen-title" style="margin-bottom:8px">Exercícios</h1>
      <p class="subtitle">Além do percurso comum, podes dar a cada aluno exercícios específicos. Escolhe-os no Catálogo ou na ficha do aluno.</p>
      @for (a of list(); track a.assignment_id) {
        <a class="row-card" [routerLink]="['/tutor/aluno', a.learner_id]">
          <div class="grow"><div class="title">“{{ a.item.text }}” → {{ a.learner_name }}</div>
            <div class="muted">@if (a.completed) { Feito · {{ a.best_score }}% } @else if (a.best_score !== null) { Em curso · {{ a.best_score }}% (precisa de 80%) } @else { Por fazer }</div></div>
        </a>
      } @empty {
        <div class="card muted">Ainda não atribuíste exercícios.</div>
      }
      <p class="muted">{{ pending() }} por fazer · {{ list().length - pending() }} feitos</p>
    </div>
  `,
})
export class TutorExercisesPage {
  protected readonly list = signal<Assignment[]>([]);
  protected readonly pending = computed(() => this.list().filter((a) => !a.completed).length);
  constructor() {
    inject(Api).get<Assignment[]>('/tutor/assignments').then((l) => this.list.set(l));
  }
}
