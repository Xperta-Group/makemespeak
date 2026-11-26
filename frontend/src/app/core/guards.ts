import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

// Nota: o inject() tem de ser chamado antes de qualquer await.

/** Só deixa entrar com sessão iniciada. */
export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return (await auth.load()) ? true : router.parseUrl('/login');
};

/** Login e registo: quem já tem sessão vai para o início. */
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const me = await auth.load();
  return me ? router.parseUrl(me.active_mode === 'TUTOR' ? '/tutor' : '/inicio') : true;
};

/** Ecrãs do tutor: só no modo tutor; no modo aprendiz vai para o início. */
export const tutorGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return (await auth.load())?.active_mode === 'TUTOR' ? true : router.parseUrl('/inicio');
};

export const adminGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return (await auth.load())?.is_admin ? true : router.parseUrl('/perfil');
};
