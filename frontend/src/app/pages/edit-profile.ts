import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { errorMessage } from '../core/api';
import { AuthService } from '../core/auth.service';
import { BackButton } from '../shared/back-button';
import { PasswordField } from '../shared/password-field';
import { Icon } from '../shared/icon';

/**
 * Editar perfil: nome, email e palavra-passe.
 * Mudar o email ou a palavra-passe pede a palavra-passe atual (segurança da conta).
 */
@Component({
  selector: 'mms-edit-profile',
  imports: [BackButton, PasswordField, FormsModule, Icon],
  template: `
    <div class="screen">
      <mms-back fallback="/perfil" />
      <h1 class="screen-title">Editar perfil</h1>

      <div class="avatar" aria-hidden="true">{{ initial() }}</div>

      <form class="card" (ngSubmit)="saveProfile()">
        <h2 class="card-title">Os meus dados</h2>
        <label class="label" for="ep-name">Nome</label>
        <input class="field" id="ep-name" name="name" autocomplete="nickname" maxlength="60" [(ngModel)]="name" />
        <label class="label" for="ep-email">Email</label>
        <input class="field" id="ep-email" name="email" type="email" autocomplete="email" [(ngModel)]="email" />
        @if (emailChanged()) {
          <label class="label" for="ep-pw">Palavra-passe atual (para confirmar o novo email)</label>
          <mms-password><input class="field" id="ep-pw" name="pw" type="password" autocomplete="current-password" [(ngModel)]="emailPassword" /></mms-password>
        }
        @if (profileError()) { <p class="form-error">{{ profileError() }}</p> }
        @if (profileOk()) { <p class="ok"><mms-icon name="check" [size]="16" /> Dados guardados</p> }
        <button class="btn" type="submit" [disabled]="!profileDirty() || busy()">Guardar</button>
      </form>

      <form class="card" (ngSubmit)="savePassword()">
        <h2 class="card-title">Mudar a palavra-passe</h2>
        <label class="label" for="ep-cur">Palavra-passe atual</label>
        <mms-password><input class="field" id="ep-cur" name="cur" type="password" autocomplete="current-password" [(ngModel)]="currentPw" /></mms-password>
        <label class="label" for="ep-new">Nova palavra-passe (mín. 6 caracteres)</label>
        <mms-password><input class="field" id="ep-new" name="new" type="password" autocomplete="new-password" [(ngModel)]="newPw" /></mms-password>
        <label class="label" for="ep-new2">Confirmar nova palavra-passe</label>
        <mms-password><input class="field" id="ep-new2" name="new2" type="password" autocomplete="new-password" [(ngModel)]="newPw2" /></mms-password>
        @if (pwError()) { <p class="form-error">{{ pwError() }}</p> }
        @if (pwOk()) { <p class="ok"><mms-icon name="check" [size]="16" /> Palavra-passe mudada</p> }
        <button class="btn secondary" type="submit" [disabled]="!currentPw || !newPw || busy()">Mudar palavra-passe</button>
      </form>
    </div>
  `,
  styles: `
    .avatar {
      width: 84px; height: 84px; border-radius: 50%; margin: 4px auto 20px;
      background: var(--primary); color: var(--on-primary);
      display: flex; align-items: center; justify-content: center; font-size: 2.2rem; font-weight: 700;
    }
    .card { padding: 18px; margin-bottom: 16px; }
    .card-title { font-size: 1rem; font-weight: 700; margin: 0 0 14px; }
    .ok { display: flex; align-items: center; gap: 6px; color: var(--u3); font-size: 0.85rem; margin: 0 0 12px; }
  `,
})
export class EditProfilePage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly me = this.auth.me;

  protected name = this.me()?.display_name ?? '';
  protected email = this.me()?.email ?? '';
  protected emailPassword = '';
  protected currentPw = '';
  protected newPw = '';
  protected newPw2 = '';

  protected readonly busy = signal(false);
  protected readonly profileError = signal('');
  protected readonly profileOk = signal(false);
  protected readonly pwError = signal('');
  protected readonly pwOk = signal(false);

  protected readonly initial = computed(() => (this.me()?.display_name ?? '?').charAt(0).toUpperCase());

  protected emailChanged(): boolean {
    return this.email.trim().toLowerCase() !== (this.me()?.email ?? '');
  }

  protected profileDirty(): boolean {
    return this.name.trim() !== (this.me()?.display_name ?? '') || this.emailChanged();
  }

  async saveProfile(): Promise<void> {
    this.profileError.set('');
    this.profileOk.set(false);
    if (!this.name.trim()) return this.profileError.set('Escreve o teu nome.');
    if (this.emailChanged() && !this.emailPassword) return this.profileError.set('Escreve a tua palavra-passe atual para mudar o email.');
    this.busy.set(true);
    try {
      const changes: Parameters<AuthService['update']>[0] = { display_name: this.name.trim() };
      if (this.emailChanged()) {
        changes.email = this.email.trim();
        changes.current_password = this.emailPassword;
      }
      const me = await this.auth.update(changes);
      this.name = me.display_name;
      this.email = me.email;
      this.emailPassword = '';
      this.profileOk.set(true);
    } catch (e) {
      this.profileError.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  async savePassword(): Promise<void> {
    this.pwError.set('');
    this.pwOk.set(false);
    if (this.newPw.length < 6) return this.pwError.set('A nova palavra-passe tem de ter pelo menos 6 caracteres.');
    if (this.newPw !== this.newPw2) return this.pwError.set('As palavras-passe novas não são iguais.');
    this.busy.set(true);
    try {
      await this.auth.changePassword(this.currentPw, this.newPw);
      this.currentPw = this.newPw = this.newPw2 = '';
      this.pwOk.set(true);
    } catch (e) {
      this.pwError.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
