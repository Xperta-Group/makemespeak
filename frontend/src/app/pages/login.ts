import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../core/api';
import { AuthService } from '../core/auth.service';
import { Icon } from '../shared/icon';

/** 01 · Iniciar sessão */
@Component({
  selector: 'mms-login',
  imports: [RouterLink, Icon, FormsModule],
  template: `
    <form class="screen" (ngSubmit)="submit()">
      <div class="brand">
        <div class="logo ipa" aria-hidden="true">ə</div>
        <div class="name">MakeMeSpeak</div>
        <div class="tag">Aprende a dizer cada som do português.</div>
      </div>
      <h1 class="screen-title" style="font-size:1.35rem">Entrar</h1>

      <input class="field" type="email" name="email" placeholder="Email" autocomplete="email" required [(ngModel)]="email" />
      <div class="pw">
        <input class="field" [type]="showPw() ? 'text' : 'password'" name="password" placeholder="Palavra-passe"
               autocomplete="current-password" required [(ngModel)]="password" />
        <button type="button" (click)="showPw.set(!showPw())"
                [attr.aria-label]="showPw() ? 'Esconder palavra-passe' : 'Mostrar palavra-passe'">
          <mms-icon [name]="showPw() ? 'eye-off' : 'eye'" [size]="18" />
        </button>
      </div>

      @if (error()) { <p class="form-error">{{ error() }}</p> }
      <button class="btn" type="submit" [disabled]="busy()">{{ busy() ? 'A entrar…' : 'Entrar' }}</button>
      <p class="muted center">Ainda não tens conta? <a class="link" routerLink="/registo">Criar conta</a></p>
    </form>
  `,
  styles: `
    .brand { display: flex; flex-direction: column; align-items: center; text-align: center; margin: 28px 0 24px; }
    .logo {
      width: 96px; height: 96px; border-radius: 28px; background: var(--u1); color: var(--on-unit);
      display: flex; align-items: center; justify-content: center; font-size: 4rem; font-weight: 700; line-height: 1;
      box-shadow: 0 6px 0 color-mix(in srgb, var(--u1) 55%, black);
    }
    .name { font-size: 1.6rem; font-weight: 700; margin-top: 14px; }
    .tag { color: var(--text-muted); font-size: 0.95rem; }

    .pw { position: relative; }
    .pw button {
      position: absolute; right: 12px; top: 14px; background: none; border: none;
      color: var(--text-muted); cursor: pointer; padding: 0;
    }
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected email = '';
  protected password = '';
  protected readonly showPw = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  async submit(): Promise<void> {
    this.error.set('');
    this.busy.set(true);
    try {
      await this.auth.login(this.email, this.password);
      this.router.navigateByUrl(this.auth.mode() === 'tutor' ? '/tutor' : '/inicio');
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
