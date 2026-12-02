import { Injectable, signal } from '@angular/core';

export type MainTabFilter = 'all' | 'unread' | 'favorites';

export type SearchTypeFilter =
    | 'all'
    | 'unread'
    | 'photos'
    | 'videos'
    | 'links'
    | 'audio'
    | 'documents'
    | 'contacts';

@Injectable({ providedIn: 'root' })
export class SearchService {
    // Filtre des 3 boutons du Header (partagé avec Discussions, Groupes, Appels)
    activeFilter = signal<MainTabFilter>('all');

    // Mode recherche du Header
    isSearchOpen = signal(false);
    query = signal('');
    searchType = signal<SearchTypeFilter>('all');

    readonly searchChips: { id: SearchTypeFilter; label: string }[] = [
        { id: 'unread', label: 'Non lues' },
        { id: 'photos', label: 'Photos' },
        { id: 'videos', label: 'Vidéos' },
        { id: 'links', label: 'Liens' },
        { id: 'audio', label: 'Audio' },
        { id: 'documents', label: 'Documents' },
        { id: 'contacts', label: 'Contacts' },
    ];

    setFilter(filter: MainTabFilter): void {
        this.activeFilter.set(filter);
    }

    openSearch(): void {
        this.isSearchOpen.set(true);
    }

    closeSearch(): void {
        this.isSearchOpen.set(false);
        this.query.set('');
        this.searchType.set('all');
    }

    resetAll(): void {
        this.activeFilter.set('all');
        this.closeSearch();
    }

    toggleType(type: SearchTypeFilter): void {
        this.searchType.update((curr) => (curr === type ? 'all' : type));
    }

    clearInput(): void {
        this.query.set('');
        this.searchType.set('all');
    }

    activeChipLabel(): string {
        return this.searchChips.find((c) => c.id === this.searchType())?.label || '';
    }
}