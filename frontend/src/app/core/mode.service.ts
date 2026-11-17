import { Injectable, inject } from '@angular/core';
import { AuthService } from './auth.service';

export type Mode = 'learner' | 'tutor';

/**
 * Modo ativo da app (reunião 4): aprendiz e tutor são modos da mesma conta.
 * O modo fica guardado no servidor (user.active_mode).
 */
@Injectable({ providedIn: 'root' })
export class ModeService {
  private readonly auth = inject(AuthService);
  readonly mode = this.auth.mode;

  async switchTo(mode: Mode): Promise<void> {
    await this.auth.update({ active_mode: mode === 'tutor' ? 'TUTOR' : 'LEARNER' });
  }
}
