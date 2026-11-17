import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, MyTutor, errorMessage } from '../core/api';
import { AuthService } from '../core/auth.service';
import { BackButton } from '../shared/back-button';

/** 11 · Associar a um tutor (o tutor aprova o pedido no painel dele). */
@Component({
  selector: 'mms-associate-tutor',
  imports: [BackButton, FormsModule],
  template: `
    <div class="screen">
      <mms-back fallback="/perfil" />
      @if (loaded()) {
        @if (tutor(); as t) {
          <h1 class="screen-title">O meu tutor</h1>
          <div class="card">
            <div class="title">{{ t.tutor_name }}</div>
            <div class="muted">
              @if (t.status === 'PENDING') { Pedido enviado (pendente) — à espera que o tutor aprove } @else { Estás associado a este tutor }
            </div>
          </div>
          <div class="spacer"></div>
          @if (error()) { <p class="form-error">{{ error() }}</p> }
          <button class="btn secondary" (click)="leave()">{{ t.status === 'PENDING' ? 'Cancelar pedido' : 'Sair do tutor' }}</button>
        } @else {
          <h1 class="screen-title">Associar a um tutor</h1>
          <p class="subtitle">Pede ao teu tutor o código de 8 caracteres</p>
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
      }
    </div>
  `,
  styles: `
    .code { position: relative; display: grid; grid-template-columns: repeat(8, 1fr); gap: 6px; margin-bottom: 14px; cursor: text; }
    .code input { position: absolute; inset: 0; opacity: 0; font-size: 16px; }
    .box { height: 46px; border-radius: 8px; background: var(--field); display: flex; align-items: center; justify-content: center; font-weight: 700; }
    .title { font-weight: 700; }
  `,
})
export class AssociateTutorPage {
  private readonly api = inject(Api);
  protected readonly tutor = signal<MyTutor | null>(null);
  protected readonly loaded = signal(false);
  protected readonly code = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected name = inject(AuthService).me()?.display_name ?? '';
  protected readonly slots = computed(() => Array.from({ length: 8 }, (_, i) => this.code()[i] ?? ''));

  constructor() {
    this.api.get<MyTutor | null>('/me/tutor').then((t) => this.tutor.set(t)).finally(() => this.loaded.set(true));
  }

  protected onCode(v: string): void {
    this.code.set(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8));
  }

  protected async send(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      this.tutor.set(await this.api.post<MyTutor>('/me/tutor', { tutor_code: this.code(), display_name: this.name.trim() }));
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async leave(): Promise<void> {
    try {
      await this.api.delete('/me/tutor');
      this.tutor.set(null);
      this.code.set('');
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }
}
