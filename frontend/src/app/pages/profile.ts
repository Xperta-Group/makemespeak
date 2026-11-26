import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../core/api';
import { AuthService } from '../core/auth.service';
import { Mode, ModeService } from '../core/mode.service';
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

        <h2 class="section-title">Modo</h2>
        <div class="segmented">
          <button [class.active]="mode() === 'learner'" (click)="switch('learner')" [disabled]="busy()">Aprendiz</button>
          <button [class.active]="mode() === 'tutor'" (click)="switch('tutor')" [disabled]="busy()">Tutor</button>
        </div>
        <p class="muted note">Como tutor acompanhas alunos e dás-lhes exercícios. Podes trocar quando quiseres.</p>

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
          <a class="row-card" routerLink="/admin/catalogo">
            <div class="grow title">Catálogo de conteúdos (admin)</div><mms-icon name="chevron-right" [size]="18" />
          </a>
          <a class="row-card" routerLink="/dev/bocas">
            <div class="grow title">Galeria dos diagramas da boca</div><mms-icon name="chevron-right" [size]="18" />
          </a>
        }
        <button class="row-card" (click)="auth.logout()">
          <div class="grow title">Terminar sessão</div><mms-icon name="logout" [size]="18" />
        </button>
      }
    </div>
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

  protected async switch(m: Mode): Promise<void> {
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
