import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { catchError, throwError } from 'rxjs';

/**
 * Endereço da API: sempre no mesmo endereço da app (/api).
 * Em desenvolvimento, o `ng serve` reencaminha /api para a API na porta 8000 (proxy.conf.json).
 * Assim funciona igual no computador e no telemóvel, com http ou https.
 */
export const API_URL = '/api';

const TOKEN_KEY = 'mms-token';

export function getToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* armazenamento indisponível */ }
}

/** Junta o token a todos os pedidos à API e, se a sessão expirar, volta ao login. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const token = getToken();
  const authReq = token && req.url.startsWith(API_URL)
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;
  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && !req.url.includes('/auth/')) {
        setToken(null);
        router.navigateByUrl('/login');
      }
      return throwError(() => err);
    }),
  );
};

/** Mensagem de erro legível a partir de uma resposta da API. */
export function errorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Não foi possível contactar o servidor. Verifica a ligação.';
    const d = err.error?.detail;
    if (typeof d === 'string') return d;
    if (Array.isArray(d) && d[0]?.msg) return String(d[0].msg).replace(/^Value error, /, '');
  }
  return 'Algo correu mal. Tenta de novo.';
}

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  get<T>(path: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(API_URL + path));
  }
  post<T>(path: string, body: unknown = {}): Promise<T> {
    return firstValueFrom(this.http.post<T>(API_URL + path, body));
  }
  put<T>(path: string, body: unknown): Promise<T> {
    return firstValueFrom(this.http.put<T>(API_URL + path, body));
  }
  patch<T>(path: string, body: unknown): Promise<T> {
    return firstValueFrom(this.http.patch<T>(API_URL + path, body));
  }
  delete<T>(path: string): Promise<T> {
    return firstValueFrom(this.http.delete<T>(API_URL + path));
  }
}

// ---------------------------------------------------------------- tipos da API

export interface Me {
  user_id: number;
  email: string;
  display_name: string;
  is_admin: boolean;
  active_mode: 'LEARNER' | 'TUTOR';
  theme: 'DARK' | 'LIGHT';
  tutor_code: string | null;
  current_level: number | null;
}

export interface Item {
  contentitem_id: number;
  text: string;
  expected_ipa: string;
  sounds: string[];
  target_symbol: string | null;
  content_type: 'IPA_SYMBOL' | 'LETTER' | 'WORD' | 'SENTENCE';
  difficulty: number;
  learning_level: number;
  lesson_id: number | null;
  /** FR-03: duração máxima da gravação, em segundos (a gravação para sozinha). */
  max_seconds: number;
  lesson_title?: string | null;
  /** Só nas lições: o aprendiz já acertou este exercício. */
  done?: boolean;
}

export type LessonStatus = 'done' | 'available' | 'locked';

export interface PathLesson {
  lesson_id: number;
  title: string;
  is_test: boolean;
  status: LessonStatus;
  best_score: number | null;
  item_count: number;
  items_done: number;
  preview: string[];        // sons em foco (IPA) ou primeiras palavras
  preview_is_ipa: boolean;
}

export interface PathUnit {
  unit_id: number;
  level: number;
  title: string;
  description: string;
  status: 'done' | 'current' | 'locked';
  lessons: PathLesson[];
}

export interface Path { units: PathUnit[]; next_lesson_id: number | null }

export interface LessonDetail {
  lesson_id: number;
  title: string;
  is_test: boolean;
  unit: { level: number; title: string };
  pass_mark: number | null;
  completed: boolean;
  items: Item[];
}

/** recognised: som ouvido (wav2vec2). accuracy: nota 0–100 do som.
 *  uncertain: a app ainda não reconhece bem este som, por isso "recognised" é só indicativo. */
export interface SoundResult {
  expected: string; recognised: string | null; match: boolean; accuracy?: number | null; uncertain?: boolean;
}

export interface AttemptResult {
  /** null na prática livre do administrador (não fica guardada). */
  attempt_id: number | null;
  score: number;
  /** Som que a app ainda não avalia com fiabilidade: a nota é indicativa e não impede de avançar. */
  approximate?: boolean;
  expected_ipa: string;
  recognised_ipa: string;
  sounds: SoundResult[];
}

export interface LessonComplete {
  score: number;
  passed: boolean;
  is_test: boolean;
  pass_mark: number;
  unit_completed: boolean;
  next_lesson_id: number | null;
}

export interface Stats {
  total_attempts: number;
  streak: number;
  today_attempts: number;
  /** Exercícios diferentes acertados hoje (objetivo do dia). */
  today_completed: number;
  average: number | null;
  accuracy_7d: number | null;
  days: { date: string; accuracy: number | null; attempts: number; completed: number }[];
  weak_sounds: { sound: string; accuracy: number; count: number }[];
  items: { contentitem_id: number; text: string; attempts: number; last_score: number; best_score: number }[];
  recent: { text: string; score: number; date: string | null }[];
  current_level: number;
}

export interface Assignment {
  assignment_id: number;
  item: Item;
  created_at: string | null;
  completed: boolean;
  best_score: number | null;
  learner_id?: number;
  learner_name?: string;
}

export interface MyTutor { association_id: number; status: 'PENDING' | 'APPROVED'; tutor_name: string }

export interface TutorDashboard {
  tutor_code: string;
  pending: { association_id: number; name: string; requested_at: string | null }[];
  students: { learner_id: number; name: string; level: number; average: number | null; attempts: number }[];
}

export interface StudentDetail {
  learner_id: number;
  name: string;
  level: number;
  unit_title: string | null;
  stats: Stats;
  assignments: Assignment[];
}

export interface AdminLesson { lesson_id: number; title: string; is_test: boolean; unit_level: number; unit_title: string }
