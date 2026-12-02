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

    // Profil et ses sous-pages
    { path: 'profil', component: Profil },
    {
        path: 'profil/edit',
        loadComponent: () =>
            import('./pages/profil/edit-profil/edit-profil').then((m) => m.EditProfilComponent),
    },
    {
        path: 'profil/compte',
        loadComponent: () =>
            import('./pages/profil/component/compte/compte').then((m) => m.Compte),
    },
    {
        path: 'profil/confidentialite',
        loadComponent: () =>
            import('./pages/profil/confidentialite/confidentialite').then(
                (m) => m.ConfidentialiteComponent
            ),
    },
    {
        path: 'profil/discussions',
        loadComponent: () =>
            import('./pages/profil/component/discussions/discussions').then((m) => m.Discussions),
    },
    {
        path: 'profil/apparence',
        loadComponent: () =>
            import('./pages/profil/component/apparence/apparence').then((m) => m.Apparence),
    },
    {
        path: 'profil/notifications',
        loadComponent: () =>
            import('./pages/profil/component/notifications/notifications').then(
                (m) => m.Notifications
            ),
    },
    {
        path: 'profil/telecharger',
        loadComponent: () =>
            import('./pages/profil/component/telecharger-app/telecharger-app').then(
                (m) => m.TelechargerApp
            ),
    },
    {
        path: 'profil/langue',
        loadComponent: () =>
            import('./pages/profil/component/langue/langue').then((m) => m.Langue),
    },
    {
        path: 'profil/aide',
        loadComponent: () =>
            import('./pages/profil/component/aide-commentaires/aide-commentaires').then(
                (m) => m.AideCommentaires
            ),
    },

    {
        path: 'select-contact',
        loadComponent: () =>
            import('./pages/select-contact/select-contact').then((m) => m.SelectContact),
    },
    { path: '**', redirectTo: 'terms' },
];