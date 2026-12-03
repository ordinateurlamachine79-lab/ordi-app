import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { filter } from 'rxjs/operators';
import { SearchService } from '../../core/services/search';
import { LanguageService, TranslationKey } from '../../core/services/language';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class Header {
  private router = inject(Router);
  searchService = inject(SearchService);
  lang = inject(LanguageService);

  currentRoute = signal<'discussions' | 'groupes' | 'appels'>('discussions');
  isMenuOpen = signal(false);

  constructor() {
    this.updateRouteState(this.router.url);
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe((e: NavigationEnd) => {
        this.updateRouteState(e.urlAfterRedirects);
        this.isMenuOpen.set(false);
        this.searchService.resetAll();
      });
  }

  private updateRouteState(url: string) {
    if (url.startsWith('/appels')) {
      this.currentRoute.set('appels');
    } else if (url.startsWith('/groupes')) {
      this.currentRoute.set('groupes');
    } else {
      this.currentRoute.set('discussions');
    }
  }

  getChipLabel(id: string): string {
    const map: Record<string, TranslationKey> = {
      unread: 'search.unread',
      photos: 'search.photos',
      videos: 'search.videos',
      links: 'search.links',
      audio: 'search.audio',
      documents: 'search.documents',
      contacts: 'search.contacts',
    };
    const key = map[id];
    return key ? this.lang.t(key) : id;
  }

  toggleMenu() {
    this.isMenuOpen.update((v) => !v);
  }

  openSearch() {
    this.searchService.openSearch();
    this.isMenuOpen.set(false);
  }

  closeSearch() {
    this.searchService.closeSearch();
  }

  goToSettings() {
    this.isMenuOpen.set(false);
    this.router.navigate(['/profil']);
  }

  onNewGroup() {
    this.isMenuOpen.set(false);
    this.router.navigate(['/select-contact'], { queryParams: { mode: 'group' } });
  }

  onMarkAllRead() {
    this.isMenuOpen.set(false);
  }
}