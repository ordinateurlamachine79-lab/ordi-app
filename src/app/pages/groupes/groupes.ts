import { Component, computed, effect, inject, signal, OnDestroy } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { collection, onSnapshot, query, where, Unsubscribe } from 'firebase/firestore';
import { firestoreDb } from '../../core/firebase.config';
import { AuthService } from '../../core/services/auth';
import { SearchService } from '../../core/services/search';
import { LanguageService } from '../../core/services/language';

interface GroupItem {
  id: string;
  name: string;
  avatar: string;
  photoUrl?: string | null;
  lastMessage: string;
  lastMessageIsMine: boolean;
  lastMessageStatus?: 'sending' | 'sent' | 'delivered' | 'read';
  time: string;
  unreadCount: number;
  isFavorite: boolean;
}

@Component({
  selector: 'app-groupes',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './groupes.html',
  styleUrl: './groupes.scss',
})
export class Groupes implements OnDestroy {
  private router = inject(Router);
  private authService = inject(AuthService);
  private searchService = inject(SearchService);
  private unsub: Unsubscribe | null = null;

  groups = signal<GroupItem[]>([]);
  lang = inject(LanguageService);

  constructor() {
    effect(() => {
      const myUid = this.authService.userProfile()?.uid;
      this.unsub?.();
      if (!myUid) {
        this.groups.set([]);
        return;
      }

      const q = query(
        collection(firestoreDb, 'groups'),
        where('members', 'array-contains', myUid)
      );
      this.unsub = onSnapshot(q, (snap) => {
        const list: GroupItem[] = snap.docs.map((d) => {
          const data = d.data();
          const name = data['name'] || 'Groupe';
          const unreadCounts = data['unreadCounts'] || {};
          return {
            id: d.id,
            name,
            avatar: name.charAt(0).toUpperCase(),
            lastMessage: data['lastMessage'] || 'Aucun message',
            lastMessageIsMine: data['lastMessageSenderUid'] === myUid,
            lastMessageStatus: data['lastMessageStatus'] || 'sent',
            photoUrl: data['photoUrl'] || null,
            time: data['time'] || '',
            unreadCount: Number(unreadCounts[myUid] || 0),
            isFavorite: false,
          };
        });
        this.groups.set(list);
      });
    });
  }

  filteredGroups = computed(() => {
    let list = this.groups();
    const q = this.searchService.query().trim().toLowerCase();

    if (this.searchService.isSearchOpen()) {
      if (this.searchService.searchType() === 'unread') {
        list = list.filter((g) => g.unreadCount > 0);
      }
      if (q) {
        list = list.filter(
          (g) => g.name.toLowerCase().includes(q) || g.lastMessage.toLowerCase().includes(q)
        );
      }
      return list;
    }

    const filter = this.searchService.activeFilter();
    if (filter === 'unread') return list.filter((g) => g.unreadCount > 0);
    if (filter === 'favorites') return list.filter((g) => g.isFavorite);
    return list;
  });

  openChat(id: string) {
    this.router.navigate(['/chat', id]);
  }

  ngOnDestroy(): void {
    this.unsub?.();
  }
}