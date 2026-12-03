import { Component, computed, effect, inject, signal, OnDestroy } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { firestoreDb } from '../../core/firebase.config';
import { AuthService } from '../../core/services/auth';
import { SearchService } from '../../core/services/search';
import { LanguageService } from '../../core/services/language';

interface CallItem {
  id: string;
  chatId: string;
  name: string;
  avatar: string;
  photoUrl?: string | null;
  date: string;
  type: 'audio' | 'video';
  direction: 'incoming' | 'outgoing' | 'missed';
  isFavorite: boolean;
  isGroup: boolean;
  createdAtMs: number;
}

@Component({
  selector: 'app-appels',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './appels.html',
  styleUrl: './appels.scss',
})
export class Appels implements OnDestroy {
  private router = inject(Router);
  private authService = inject(AuthService);
  private searchService = inject(SearchService);

  private unsub: Unsubscribe | null = null;
  private userCache = new Map<string, { username: string; photoUrl: string | null }>();

  calls = signal<CallItem[]>([]);
  lang = inject(LanguageService);

  constructor() {
    effect(() => {
      const myUid = this.authService.userProfile()?.uid;
      if (!myUid) return;

      this.unsub?.();
      const q = query(
        collection(firestoreDb, 'calls'),
        where('participants', 'array-contains', myUid)
      );

      this.unsub = onSnapshot(q, async (snap) => {
        const list = await Promise.all(
          snap.docs.map(async (callDoc) => {
            const data = callDoc.data();
            const participants: string[] = Array.isArray(data['participants'])
              ? data['participants']
              : [];
            const otherUid =
              participants.find((uid) => uid !== myUid) ||
              (data['callerUid'] === myUid ? data['calleeUid'] : data['callerUid']) ||
              '';

            let realName =
              data['callerUid'] === myUid
                ? data['name'] || 'Utilisateur'
                : data['callerName'] || data['name'] || 'Utilisateur';
            let realPhoto: string | null = data['photoUrl'] || null;

            if (otherUid) {
              const profile = await this.getUserProfile(otherUid);
              if (profile) {
                realName = profile.username || realName;
                realPhoto = profile.photoUrl;
              }
            }

            let direction: 'incoming' | 'outgoing' | 'missed' = 'outgoing';
            if (data['status'] === 'rejected' || data['direction'] === 'missed') {
              direction = 'missed';
            } else if (data['callerUid'] && data['callerUid'] !== myUid) {
              direction = 'incoming';
            }

            const createdAtMs =
              typeof data['createdAt']?.toMillis === 'function'
                ? data['createdAt'].toMillis()
                : 0;

            return {
              id: callDoc.id,
              chatId: data['chatId'] || callDoc.id,
              name: realName,
              avatar: realName.charAt(0).toUpperCase(),
              photoUrl: realPhoto,
              date: data['date'] || '',
              type: data['type'] || 'audio',
              direction,
              isFavorite: !!data['isFavorite'],
              isGroup: !!data['isGroup'],
              createdAtMs,
            } as CallItem;
          })
        );

        // Trier du plus récent au plus ancien
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        this.calls.set(list);
      });
    });
  }

  private async getUserProfile(
    uid: string
  ): Promise<{ username: string; photoUrl: string | null } | null> {
    if (this.userCache.has(uid)) {
      return this.userCache.get(uid)!;
    }
    try {
      const snap = await getDoc(doc(firestoreDb, 'users', uid));
      if (!snap.exists()) return null;
      const data = snap.data();
      const profile = {
        username: data['username'] || '',
        photoUrl: data['photoUrl'] || null,
      };
      this.userCache.set(uid, profile);
      return profile;
    } catch {
      return null;
    }
  }

  filteredCalls = computed(() => {
    let list = this.calls();
    const q = this.searchService.query().trim().toLowerCase();

    if (this.searchService.isSearchOpen()) {
      if (q) list = list.filter((c) => c.name.toLowerCase().includes(q));
      return list;
    }

    const filter = this.searchService.activeFilter();
    if (filter === 'unread') return list.filter((c) => c.direction === 'missed');
    if (filter === 'favorites') return list.filter((c) => c.isFavorite);
    return list;
  });

  openChat(chatId: string) {
    this.router.navigate(['/chat', chatId]);
  }

  startCall(event: Event, item: CallItem) {
    event.stopPropagation();
    this.router.navigate(['/call', item.chatId], {
      queryParams: { type: item.type, name: item.name },
    });
  }

  ngOnDestroy(): void {
    this.unsub?.();
  }
}