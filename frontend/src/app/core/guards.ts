import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService, homePath } from './auth.service';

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
  return me ? router.parseUrl(homePath(me)) : true;
};

/** Ecrãs de aprendiz (percurso, lições, progresso…): o administrador vai para a sua interface. */
export const learnerGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const me = await auth.load();
  return me?.is_admin ? router.parseUrl(homePath(me)) : true;
};

/** Ecrãs do tutor: só no modo tutor; no modo aprendiz vai para o início. */
export const tutorGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const me = await auth.load();
  return me?.active_mode === 'TUTOR' && !me.is_admin ? true : router.parseUrl(homePath(me));
};

export const adminGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return (await auth.load())?.is_admin ? true : router.parseUrl('/perfil');
};
