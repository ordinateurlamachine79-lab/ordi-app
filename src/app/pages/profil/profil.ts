import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/services/auth';
import { LanguageService } from '../../core/services/language';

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
  lang = inject(LanguageService);

  isDarkMode = signal(false);
  selectedAccent = signal('#a63a3a');

  searchOpen = signal(false);
  searchQuery = signal('');

  profilFeatures = computed(() => [
    { title: this.lang.t('profil.editProfile'), desc: this.lang.t('profil.editProfileDesc'), route: '/profil/edit' },
    { title: this.lang.t('profil.account'), desc: this.lang.t('profil.accountDesc'), route: '/profil/compte' },
    { title: this.lang.t('profil.privacy'), desc: this.lang.t('profil.privacyDesc'), route: '/profil/confidentialite' },
    { title: this.lang.t('profil.disappearing'), desc: this.lang.t('profil.disappearingDesc'), route: '/profil/confidentialite', section: 'disappearing' },
    { title: this.lang.t('profil.blocked'), desc: this.lang.t('profil.blockedDesc'), route: '/profil/confidentialite', section: 'blocked' },
    { title: this.lang.t('profil.chats'), desc: this.lang.t('profil.chatsDesc'), route: '/profil/discussions' },
    { title: this.lang.t('profil.appearance'), desc: this.lang.t('profil.appearanceDesc'), route: '/profil/apparence' },
    { title: this.lang.t('profil.notifications'), desc: this.lang.t('profil.notificationsDesc'), route: '/profil/notifications' },
    { title: this.lang.t('profil.download'), desc: this.lang.t('profil.downloadDesc'), route: '/profil/telecharger' },
    { title: this.lang.t('profil.language'), desc: this.lang.t('lang.currentLabel'), route: '/profil/langue' },
    { title: this.lang.t('profil.help'), desc: this.lang.t('profil.helpDesc'), route: '/profil/aide' },
  ]);

  filteredFeatures() {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return [];
    return this.profilFeatures().filter(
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
    return this.lang.t('lang.currentLabel');
  }
}