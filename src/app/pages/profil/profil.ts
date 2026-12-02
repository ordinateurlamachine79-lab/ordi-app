import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth';
import { FormsModule } from '@angular/forms';
// Dans la classe Profil :

type SettingsSection =
  | 'main'
  | 'compte'
  | 'confidentialite'
  | 'discussions'
  | 'apparence'
  | 'app-theme'
  | 'chat-theme'
  | 'notifications'
  | 'langue'
  | 'aide';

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
  activeSection = signal<SettingsSection>('main');

  // États des paramètres interactifs
  readReceipts = signal(true);
  cameraEffects = signal(true);
  enterToSend = signal(false);
  mediaVisibility = signal(true);
  stickerSuggestions = signal(true);
  keepArchived = signal(true);
  messageSounds = signal(true);
  reminders = signal(true);
  highPriorityNotif = signal(true);
  reactionNotif = signal(true);

  // Apparence & Langue
  isDarkMode = signal(false);
  selectedAccent = signal('#a63a3a');
  selectedChatTheme = signal('default');
  selectedLanguage = signal('fr');

  searchOpen = signal(false);
  searchQuery = signal('');

  readonly profilFeatures = [
    { title: 'Modifier le profil', desc: 'Photo, nom, infos, @nom, liens', route: '/profil/edit' },
    { title: 'Confidentialité', desc: 'Présence, photo, statut, bloqués', route: '/profil/confidentialite' },
    { title: 'Présence en ligne', desc: 'Dernière présence et statut en ligne', route: '/profil/confidentialite', section: 'presence' },
    { title: 'Photo de profil (confidentialité)', desc: 'Qui peut voir ma photo', route: '/profil/confidentialite', section: 'photo' },
    { title: 'Messages éphémères', desc: 'Délai avant disparition', route: '/profil/confidentialite', section: 'disappearing' },
    { title: 'Groupes', desc: 'Qui peut m’ajouter à des groupes', route: '/profil/confidentialite', section: 'groups' },
    { title: 'Appels (numéros inconnus)', desc: 'Mode silencieux', route: '/profil/confidentialite', section: 'calls' },
    { title: 'Comptes bloqués', desc: 'Bloquer ou débloquer un contact', route: '/profil/confidentialite', section: 'blocked' },
    { title: 'Paramètres avancés', desc: 'Protection IP, comptes inconnus, liens', route: '/profil/confidentialite', section: 'advanced' },
  ];

  
  accentColors = [
    '#a63a3a', '#2b2b2b', '#009fe3', '#b854d4', '#e5356d', '#2463eb',
    '#0b4f7c', '#5b4bdb', '#689f38', '#00a884', '#00796b', '#3b4d3b',
    '#e6c800', '#bca382', '#946746', '#6b182c', '#e5b217', '#e56f51',
    '#e5093c', '#e64219',
  ];

  chatThemes = [
    { id: 'default', bg: '#efeae2', bubble: '#f8e8e8' },
    { id: 'ocean', bg: '#2b5876', bubble: '#e07a5f' },
    { id: 'forest', bg: '#e85d04', bubble: '#590d22' },
    { id: 'sun', bg: '#ffb703', bubble: '#caf0f8' },
    { id: 'dark', bg: '#0b141a', bubble: '#2a3942' },
    { id: 'minimal-dark', bg: '#ffffff', bubble: '#222222' },
    { id: 'minimal-purple', bg: '#ffffff', bubble: '#6c47ff' },
    { id: 'minimal-blue', bg: '#ffffff', bubble: '#2563eb' },
  ];
  
  languages = [
    { code: 'fr', native: 'Français', sub: "langue de l'appareil" },
    { code: 'en', native: 'English', sub: 'Anglais' },
    { code: 'ha', native: 'Hausa', sub: 'Haoussa' },
    { code: 'ar', native: 'العربية', sub: 'Arabe' },
    { code: 'es', native: 'Español', sub: 'Espagnol' },
    { code: 'de', native: 'Deutsch', sub: 'Allemand' },
    { code: 'pt', native: 'Português', sub: 'Portugais' },
    { code: 'zh', native: '简体中文', sub: 'Chinois simplifié' },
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
  openSection(section: SettingsSection) {
    this.activeSection.set(section);
  }

  goBack() {
    const current = this.activeSection();
    if (current === 'app-theme' || current === 'chat-theme') {
      this.activeSection.set('apparence');
    } else if (current !== 'main') {
      this.activeSection.set('main');
    } else {
      this.router.navigate(['/discussions']);
    }
  }

  getLanguageLabel(): string {
    const found = this.languages.find((l) => l.code === this.selectedLanguage());
    return found ? `${found.native} (${found.sub})` : 'Français';
  }
}