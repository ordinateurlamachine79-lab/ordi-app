import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/services/auth';

@Component({
  selector: 'app-profil',
  standalone: true,
  imports: [RouterLink, FormsModule],
  templateUrl: './profil.html',
  styleUrl: './profil.scss',
})
export class Profil {
  private router = inject(Router);
  authService = inject(AuthService);

  isDarkMode = signal(false);
  selectedAccent = signal('#a63a3a');
  selectedLanguage = signal('fr');

  searchOpen = signal(false);
  searchQuery = signal('');

  readonly profilFeatures = [
    { title: 'Modifier le profil', desc: 'Photo, nom, infos, @nom, liens', route: '/profil/edit' },
    { title: 'Compte', desc: 'Notifications de sécurité, changement de numéro', route: '/profil/compte' },
    { title: 'Confidentialité', desc: 'Présence, photo, statut, bloqués', route: '/profil/confidentialite' },
    { title: 'Messages éphémères', desc: 'Délai avant disparition', route: '/profil/confidentialite', section: 'disappearing' },
    { title: 'Comptes bloqués', desc: 'Bloquer ou débloquer un contact', route: '/profil/confidentialite', section: 'blocked' },
    { title: 'Discussions', desc: 'Historique des discussions, sauvegarde', route: '/profil/discussions' },
    { title: 'Apparence', desc: 'Mode sombre, couleurs, thèmes', route: '/profil/apparence' },
    { title: 'Notifications', desc: 'Sonneries des messages, groupes et appels', route: '/profil/notifications' },
    { title: "Télécharger l'application", desc: 'Version Android (APK), Apple, Windows', route: '/profil/telecharger' },
    { title: "Langue de l'application", desc: 'Changer la langue', route: '/profil/langue' },
    { title: 'Aide et commentaires', desc: "Centre d'aide, contact, infos", route: '/profil/aide' },
  ];

  filteredFeatures() {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return [];
    return this.profilFeatures.filter(
      (f) => f.title.toLowerCase().includes(q) || f.desc.toLowerCase().includes(q)
    );
  }

  openFeature(item: { route: string; section?: string }): void {
    this.searchOpen.set(false);
    this.searchQuery.set('');
    this.router.navigate([item.route], {
      queryParams: item.section ? { section: item.section } : undefined,
    });
  }

  goBack(): void {
    this.router.navigate(['/discussions']);
  }

  getLanguageLabel(): string {
    return this.selectedLanguage() === 'fr' ? "Français (langue de l'appareil)" : this.selectedLanguage();
  }
}