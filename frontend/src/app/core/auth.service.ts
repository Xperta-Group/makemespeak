import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api, Me, getToken, setToken } from './api';
import { ThemeService } from './theme.service';

export type Mode = 'learner' | 'tutor' | 'admin';

export function homePath(me: Me | null): string {
  if (me?.is_admin) return '/admin/praticar';
  return me?.active_mode === 'TUTOR' ? '/tutor' : '/inicio';
}

/** Sessão do utilizador: login, registo, dados da conta e preferências (modo, tema). */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly theme = inject(ThemeService);

  readonly me = signal<Me | null>(null);
  /** O administrador tem sempre a sua interface (não está a aprender nem a acompanhar alunos). */
  readonly mode = computed<Mode>(() =>
    this.me()?.is_admin ? 'admin' : this.me()?.active_mode === 'TUTOR' ? 'tutor' : 'learner',
  );
  /** Primeiro ecrã depois de entrar. */
  readonly homePath = computed(() => homePath(this.me()));
  private loading: Promise<Me | null> | null = null;

  /** Carrega a conta a partir do token guardado (uma vez). */
  load(): Promise<Me | null> {
    if (this.me()) return Promise.resolve(this.me());
    if (!getToken()) return Promise.resolve(null);
    this.loading ??= this.api.get<Me>('/me')
      .then((me) => this.setMe(me))
      .catch(() => { setToken(null); return null; })
      .finally(() => (this.loading = null));
    return this.loading;
  }

  async login(email: string, password: string): Promise<void> {
    const r = await this.api.post<{ token: string; user: Me }>('/auth/login', { email, password });
    setToken(r.token);
    this.setMe(r.user);
  }

  async register(display_name: string, email: string, password: string): Promise<void> {
    const r = await this.api.post<{ token: string; user: Me }>('/auth/register', { display_name, email, password });
    setToken(r.token);
    this.setMe(r.user);
  }

  async update(
    changes: Partial<Pick<Me, 'display_name' | 'email' | 'active_mode' | 'theme'>> & { current_password?: string },
  ): Promise<Me> {
    return this.setMe(await this.api.patch<Me>('/me', changes));
  }

  async changePassword(current_password: string, new_password: string): Promise<void> {
    await this.api.post('/me/password', { current_password, new_password });
  }

  logout(): void {
    setToken(null);
    this.me.set(null);
    this.router.navigateByUrl('/login');
  }

  private setMe(me: Me): Me {
    this.me.set(me);
    this.theme.theme.set(me.theme === 'LIGHT' ? 'light' : 'dark');
    return me;
  }
}
