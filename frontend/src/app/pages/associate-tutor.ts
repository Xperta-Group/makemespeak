import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, MyTutor, errorMessage } from '../core/api';
import { AuthService } from '../core/auth.service';
import { BackButton } from '../shared/back-button';

/**
 * 11 · Os meus tutores. Um aprendiz pode ter vários tutores ao mesmo tempo
 * (professor, terapeuta da fala, pais — SRS FR-25); cada um aprova o pedido no seu painel.
 */
@Component({
  selector: 'mms-associate-tutor',
  imports: [BackButton, FormsModule],
  template: `
    <div class="screen">
      <mms-back fallback="/perfil" />
      @if (loaded()) {
        <h1 class="screen-title">Os meus tutores</h1>
        @if (tutors().length) {
          @for (t of tutors(); track t.association_id) {
            <div class="card tutor">
              <div class="grow">
                <div class="title">{{ t.tutor_name }}</div>
                <div class="muted">
                  @if (t.status === 'PENDING') { Pedido enviado — à espera que o tutor aprove } @else { Associado }
                </div>
              </div>
              <button class="btn secondary small" (click)="leave(t)">
                {{ confirming() === t.association_id ? 'Confirmar' : t.status === 'PENDING' ? 'Cancelar pedido' : 'Sair' }}
              </button>
            </div>
          }
        } @else {
          <p class="subtitle">Ainda não tens tutores.</p>
        }

        <h2 class="section-title">{{ tutors().length ? 'Adicionar outro tutor' : 'Associar a um tutor' }}</h2>
        <p class="muted hint">Pede ao tutor o código de 8 caracteres. Podes ter mais do que um (por exemplo, um professor e os teus pais).</p>
        <label class="code" (click)="codeInput.focus()">
          <input #codeInput maxlength="8" autocomplete="off" autocapitalize="characters" aria-label="Código do tutor"
                 [value]="code()" (input)="onCode($any($event.target).value)" />
          @for (c of slots(); track $index) {
            <span class="box">{{ c }}</span>
          }
        </label>
        <input class="field" placeholder="O teu nome de apresentação" [(ngModel)]="name" />
        @if (error()) { <p class="form-error">{{ error() }}</p> }
        <button class="btn" [disabled]="code().length < 8 || !name.trim() || busy()" (click)="send()">Enviar pedido</button>
      }
    </div>
  `,
  styles: `
    .tutor { display: flex; align-items: center; gap: 12px; }
    .grow { flex: 1; min-width: 0; }
    .title { font-weight: 700; overflow-wrap: anywhere; }
    .small { width: auto; min-height: 38px; padding: 0 14px; font-size: 0.85rem; }
    .hint { margin: -6px 0 12px; font-size: 0.9rem; }
    .code { position: relative; display: grid; grid-template-columns: repeat(8, 1fr); gap: 6px; margin-bottom: 14px; cursor: text; }
    .code input { position: absolute; inset: 0; opacity: 0; font-size: 16px; }
    .box { height: 46px; border-radius: 8px; background: var(--field); display: flex; align-items: center; justify-content: center; font-weight: 700; }
  `,
})
export class AssociateTutorPage {
  private readonly api = inject(Api);
  protected readonly tutors = signal<MyTutor[]>([]);
  protected readonly loaded = signal(false);
  protected readonly code = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  /** Sair de um tutor pede um segundo toque, para não acontecer sem querer. */
  protected readonly confirming = signal<number | null>(null);
  protected name = inject(AuthService).me()?.display_name ?? '';
  protected readonly slots = computed(() => Array.from({ length: 8 }, (_, i) => this.code()[i] ?? ''));

  constructor() {
    this.api.get<MyTutor[]>('/me/tutors').then((t) => this.tutors.set(t)).finally(() => this.loaded.set(true));
  }

  protected onCode(v: string): void {
    this.code.set(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8));
  }

  protected async send(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      const t = await this.api.post<MyTutor>('/me/tutors', { tutor_code: this.code(), display_name: this.name.trim() });
      this.tutors.update((list) => [...list, t]);
      this.code.set('');
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async leave(t: MyTutor): Promise<void> {
    if (this.confirming() !== t.association_id) {
      this.confirming.set(t.association_id);
      return;
    }
    this.error.set('');
    try {
      await this.api.delete(`/me/tutors/${t.association_id}`);
      this.tutors.update((list) => list.filter((x) => x.association_id !== t.association_id));
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.confirming.set(null);
    }
  }
}
