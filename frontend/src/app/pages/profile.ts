import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../core/api';
import { AuthService } from '../core/auth.service';
import { ModeService } from '../core/mode.service';
import { Icon } from '../shared/icon';

/** Perfil: troca de modo aprendiz/tutor (reunião 4), tema (reunião 4) e conta. */
@Component({
  selector: 'mms-profile',
  imports: [RouterLink, Icon],
  template: `
    <div class="screen">
      <div style="height:24px"></div>
      @if (me(); as m) {
        <div class="me">
          <div class="avatar">{{ initial() }}</div>
          <div class="who"><div class="screen-title" style="font-size:1.3rem;margin:0">{{ m.display_name }}</div><div class="muted">{{ m.email }}</div></div>
        </div>
        <a class="btn secondary edit" routerLink="/perfil/editar"><mms-icon name="edit" [size]="18" /> Editar perfil</a>

        @if (mode() !== 'admin') {
          <h2 class="section-title">Modo</h2>
          <div class="segmented">
            <button [class.active]="mode() === 'learner'" (click)="switch('learner')" [disabled]="busy()">Aprendiz</button>
            <button [class.active]="mode() === 'tutor'" (click)="switch('tutor')" [disabled]="busy()">Tutor</button>
          </div>
          <p class="muted note">Como tutor acompanhas alunos e dás-lhes exercícios. Podes trocar quando quiseres.</p>
        }

        <h2 class="section-title">Tema</h2>
        <div class="segmented">
          <button [class.active]="m.theme === 'DARK'" (click)="theme('DARK')">Escuro</button>
          <button [class.active]="m.theme === 'LIGHT'" (click)="theme('LIGHT')">Claro</button>
        </div>
        @if (error()) { <p class="form-error">{{ error() }}</p> }

        <h2 class="section-title">Conta</h2>
        @if (mode() === 'learner') {
          <a class="row-card" routerLink="/associar-tutor">
            <div class="grow title">Os meus tutores</div><mms-icon name="chevron-right" [size]="18" />
          </a>
        }
        @if (m.is_admin) {
          <a class="row-card" routerLink="/dev/bocas">
            <div class="grow title">Galeria dos diagramas da boca</div><mms-icon name="chevron-right" [size]="18" />
          </a>
        }
        <button class="row-card" (click)="askLogout.set(true)">
          <div class="grow title">Terminar sessão</div><mms-icon name="logout" [size]="18" />
        </button>
      }
    </div>

    @if (askLogout()) {
      <div class="dialog-backdrop" (click)="askLogout.set(false)"></div>
      <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="logout-title" aria-describedby="logout-text"
           (keydown.escape)="askLogout.set(false)">
        <div class="dialog-icon"><mms-icon name="logout" [size]="26" /></div>
        <h2 id="logout-title" class="dialog-title">Queres mesmo sair?</h2>
        <p id="logout-text" class="muted">
          Vais terminar a sessão neste dispositivo. O teu progresso fica guardado e podes voltar a entrar quando quiseres.
        </p>
        <div class="dialog-actions">
          <button #stay class="btn secondary" type="button" (click)="askLogout.set(false)">Ficar</button>
          <button class="btn danger" type="button" (click)="auth.logout()">Sair</button>
        </div>
      </div>
    }
  `,
  styles: `
    .me { display: flex; align-items: center; gap: 14px; }
    .avatar {
      width: 60px; height: 60px; border-radius: 50%; background: var(--primary); color: var(--on-primary);
      display: flex; align-items: center; justify-content: center; font-size: 1.5rem; font-weight: 700;
    }
    .note { margin: -8px 0 0; }
    .who { min-width: 0; overflow-wrap: anywhere; }
    .edit { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 16px; text-decoration: none; }

    /* Confirmação para terminar sessão (o mesmo estilo da do Painel do tutor) */
    .dialog-backdrop {
      position: fixed; inset: 0; z-index: 30; background: rgba(0, 0, 0, 0.55);
      backdrop-filter: blur(3px); animation: fade 0.15s ease-out;
    }
    .dialog {
      position: fixed; z-index: 31; left: 50%; top: 50%; transform: translate(-50%, -50%);
      width: min(calc(100% - 40px), 380px); padding: 26px 20px 20px; border-radius: 22px;
      background: var(--surface); text-align: center; box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
      animation: pop 0.18s ease-out;
    }
    @keyframes pop { from { opacity: 0; transform: translate(-50%, -46%) scale(0.94); } }
    @keyframes fade { from { opacity: 0; } }
    .dialog-icon {
      width: 60px; height: 60px; margin: 0 auto 14px; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      background: var(--error-bg); color: var(--error);
    }
    .dialog-title { font-size: 1.2rem; font-weight: 700; margin: 0 0 8px; }
    .dialog p { margin: 0 0 22px; font-size: 0.92rem; line-height: 1.45; }
    .dialog-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .dialog-actions .btn { margin: 0; }
    .btn.danger { background: var(--error); color: #fff; box-shadow: 0 4px 0 color-mix(in srgb, var(--error) 60%, black); }
    .btn.danger:active { box-shadow: 0 1px 0 color-mix(in srgb, var(--error) 60%, black); }
  `,
})
export class ProfilePage {
  protected readonly auth = inject(AuthService);
  private readonly modes = inject(ModeService);
  private readonly router = inject(Router);
  protected readonly me = this.auth.me;
  protected readonly mode = this.modes.mode;
  protected readonly initial = computed(() => (this.me()?.display_name ?? '?').charAt(0).toUpperCase());
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  /** Janela de confirmação antes de terminar a sessão. */
  protected readonly askLogout = signal(false);
  private readonly stay = viewChild<ElementRef<HTMLButtonElement>>('stay');

  constructor() {
    // Ao abrir a confirmação, o foco vai para "Ficar" (Esc e Enter não terminam a sessão por engano)
    effect(() => {
      if (this.askLogout()) queueMicrotask(() => this.stay()?.nativeElement.focus());
    });
  }

  protected async switch(m: 'learner' | 'tutor'): Promise<void> {
    if (this.mode() === m) return;
    this.busy.set(true);
    try {
      await this.modes.switchTo(m);
      this.router.navigateByUrl(m === 'tutor' ? '/tutor' : '/inicio');
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected theme(t: 'DARK' | 'LIGHT'): void {
    this.auth.update({ theme: t }).catch((e) => this.error.set(errorMessage(e)));
  }
}
