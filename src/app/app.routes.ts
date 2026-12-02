import { Routes } from '@angular/router';
import { MainLayout } from './layout/main-layout/main-layout';
import { Discussions } from './pages/discussions/discussions';
import { Groupes } from './pages/groupes/groupes';
import { Appels } from './pages/appels/appels';
import { ChatRoom } from './pages/chat-room/chat-room';
import { CallScreen } from './pages/call-screen/call-screen';
import { Profil } from './pages/profil/profil';

import { NumberLogin } from './pages/auth/number-login/number-login';
import { Terms } from './pages/auth/terms/terms';
import { GoogleLogin } from './pages/auth/google-login/google-login';
import { ProfileSetup } from './pages/auth/profile-setup/profile-setup';

export const routes: Routes = [
    // Parcours de démarrage et d'inscription
    { path: '', redirectTo: 'terms', pathMatch: 'full' },
    { path: 'terms', component: Terms },
    { path: 'number-login', component: NumberLogin },
    { path: 'google-login', component: GoogleLogin },
    { path: 'profile-setup', component: ProfileSetup },

    // Application principale (avec Header et Barre de navigation)
    {
        path: '',
        component: MainLayout,
        children: [
            { path: 'discussions', component: Discussions },
            { path: 'groupes', component: Groupes },
            { path: 'appels', component: Appels },
        ],
    },

    // Pages plein écran
    { path: 'chat/:id', component: ChatRoom },
    {
        path: 'contact/:id',
        loadComponent: () => import('./pages/contact-profile/contact-profile').then((m) => m.ContactProfile),
    },
    { path: 'call/:id', component: CallScreen },
    { path: 'profil', component: Profil },
    {
        path: 'profil/edit',
        loadComponent: () =>
            import('./pages/profil/edit-profil/edit-profil').then((m) => m.EditProfilComponent),
    },
    {
        path: 'profil/confidentialite',
        loadComponent: () =>
            import('./pages/profil/confidentialite/confidentialite').then(
                (m) => m.ConfidentialiteComponent
            ),
    },
    {
        path: 'select-contact',
        loadComponent: () =>
            import('./pages/select-contact/select-contact').then((m) => m.SelectContact),
    },
    { path: '**', redirectTo: 'terms' },
];