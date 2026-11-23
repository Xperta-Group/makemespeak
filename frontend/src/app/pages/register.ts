import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../core/api';
import { AuthService } from '../core/auth.service';
import { BackButton } from '../shared/back-button';
import { PasswordField } from '../shared/password-field';

/** 02 · Registo — sem escolha de aprendiz/tutor (é um modo da app — reunião 4) */
@Component({
  selector: 'mms-register',
  imports: [RouterLink, BackButton, PasswordField, FormsModule],
  template: `
    <form class="screen" (ngSubmit)="submit()">
      <mms-back fallback="/login" />
      <h1 class="screen-title">Criar conta</h1>
      <p class="subtitle">Depois podes usar a app para aprender ou como tutor.</p>

      <input class="field" name="name" placeholder="Nome de apresentação" autocomplete="nickname" required [(ngModel)]="name" />
      <input class="field" type="email" name="email" placeholder="Email" autocomplete="email" required [(ngModel)]="email" />
      <mms-password><input class="field" type="password" name="pw" placeholder="Palavra-passe (mín. 6 caracteres)" autocomplete="new-password" required [(ngModel)]="password" /></mms-password>
      <mms-password><input class="field" type="password" name="pw2" placeholder="Confirmar palavra-passe" autocomplete="new-password" required [(ngModel)]="confirm" /></mms-password>

      <label class="terms">
        <input type="checkbox" name="terms" [(ngModel)]="accepted" />
        <span>Aceito os termos de utilização</span>
      </label>

      @if (error()) { <p class="form-error">{{ error() }}</p> }
      <button class="btn" type="submit" [disabled]="!accepted || busy()">{{ busy() ? 'A criar…' : 'Criar conta' }}</button>
      <p class="muted center">Já tens conta? <a class="link" routerLink="/login">Inicia sessão</a></p>
    </form>
  `,
  styles: `
    .terms { display: flex; gap: 10px; align-items: center; font-size: 0.8rem; color: var(--text-muted); margin: 4px 0 16px; }
    .terms input { width: 18px; height: 18px; accent-color: var(--primary); }
  `,
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected name = '';
  protected email = '';
  protected password = '';
  protected confirm = '';
  protected accepted = false;
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  async submit(): Promise<void> {
    this.error.set('');
    if (this.password.length < 6) return this.error.set('A palavra-passe tem de ter pelo menos 6 caracteres.');
    if (this.password !== this.confirm) return this.error.set('As palavras-passe não são iguais.');
    this.busy.set(true);
    try {
      await this.auth.register(this.name, this.email, this.password);
      this.router.navigateByUrl('/inicio');
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
