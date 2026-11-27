import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard, learnerGuard, tutorGuard } from './core/guards';
import { Shell } from './layout/shell';
import { AdminCataloguePage, AdminEditItemPage } from './pages/admin';
import { AdminPracticeItemPage, AdminPracticePage } from './pages/admin-practice';
import { AssignmentPage } from './pages/assignment';
import { AssociateTutorPage } from './pages/associate-tutor';
import { DevMouthsPage } from './pages/dev-mouths';
import { EditProfilePage } from './pages/edit-profile';
import { HomePage } from './pages/home';
import { IpaPage } from './pages/ipa';
import { LessonPlayerPage } from './pages/lesson-player';
import { LoginPage } from './pages/login';
import { PathPage } from './pages/path';
import { ProfilePage } from './pages/profile';
import { ProgressPage } from './pages/progress';
import { RegisterPage } from './pages/register';
import { TutorCataloguePage } from './pages/tutor-catalogue';
import {
  StudentDetailPage, TutorDashboardPage, TutorExercisesPage,
} from './pages/tutor';

/** Os números são os do fluxograma do 1.º protótipo de UI. */
export const routes: Routes = [
  { path: 'login', component: LoginPage, canActivate: [guestGuard] },        // 01
  { path: 'registo', component: RegisterPage, canActivate: [guestGuard] },   // 02
  {
    path: '',
    canActivate: [authGuard],
    children: [
      // Ecrãs sem barra de navegação
      { path: 'licao/:id', component: LessonPlayerPage, canActivate: [learnerGuard] },                    // 05–09 (treino e resultado)
      { path: 'tarefa/:id', component: AssignmentPage, canActivate: [learnerGuard] },                     // exercício do tutor
      { path: 'associar-tutor', component: AssociateTutorPage, canActivate: [learnerGuard] },             // 11
      { path: 'perfil/editar', component: EditProfilePage },
      { path: 'tutor/aluno/:id', component: StudentDetailPage, canActivate: [tutorGuard] },             // 13
      { path: 'admin/item/novo', component: AdminEditItemPage, canActivate: [adminGuard] },  // 15
      { path: 'admin/item/:id', component: AdminEditItemPage, canActivate: [adminGuard] },
      { path: 'admin/praticar/:id', component: AdminPracticeItemPage, canActivate: [adminGuard] }, // prática livre
      { path: 'dev/bocas', component: DevMouthsPage },                       // galeria dos diagramas
      {
        // Ecrãs com barra de navegação
        path: '',
        component: Shell,
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'inicio' },
          { path: 'inicio', component: HomePage, canActivate: [learnerGuard] },                           // 03
          { path: 'aulas', component: PathPage, canActivate: [learnerGuard] },                            // 04 → percurso
          { path: 'ipa', component: IpaPage },                               // reunião 4
          { path: 'progresso', component: ProgressPage, canActivate: [learnerGuard] },                    // 10
          { path: 'perfil', component: ProfilePage },
          { path: 'tutor', component: TutorDashboardPage, canActivate: [tutorGuard] },                  // 12
          { path: 'tutor/catalogo', component: TutorCataloguePage, canActivate: [tutorGuard] },        // exercícios para atribuir
          { path: 'tutor/alunos', redirectTo: 'tutor' },                     // os alunos estão no Painel
          { path: 'tutor/exercicios', component: TutorExercisesPage, canActivate: [tutorGuard] },
          { path: 'admin/catalogo', component: AdminCataloguePage, canActivate: [adminGuard] }, // 14
          { path: 'admin/praticar', component: AdminPracticePage, canActivate: [adminGuard] },  // todos os exercícios
        ],
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
