import { Component, effect, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { firestoreDb } from '../../core/firebase.config';
import { AuthService } from '../../core/services/auth';
import { CallService } from '../../core/services/call';
import { LanguageService } from '../../core/services/language';

@Component({
  selector: 'app-bottom-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './bottom-nav.html',
  styleUrl: './bottom-nav.scss',
})
export class BottomNav {
  private authService = inject(AuthService);
  private callService = inject(CallService);

  unreadDiscussions = signal(0);
  unreadGroups = signal(0);
  unreadCalls = signal(0);

  lang = inject(LanguageService);

  constructor() {
    effect((onCleanup) => {
      const user = this.authService.currentUser();
      if (!user) {
        this.unreadDiscussions.set(0);
        this.unreadGroups.set(0);
        this.unreadCalls.set(0);
        return;
      }

      const uid = user.uid;

      // 1. Nombre de discussions privées contenant des messages non lus (style WhatsApp)
      const chatsQuery = query(
        collection(firestoreDb, 'chats'),
        where('participants', 'array-contains', uid)
      );
      const unsubChats = onSnapshot(chatsQuery, (snap) => {
        let total = 0;
        snap.forEach((d) => {
          const counts = d.data()['unreadCounts'] as Record<string, number> | undefined;
          if (Number(counts?.[uid] || 0) > 0) {
            total += 1;
          }
        });
        this.unreadDiscussions.set(total);
      });

      // 2. Nombre de groupes contenant des messages non lus (style WhatsApp)
      const groupsQuery = query(
        collection(firestoreDb, 'groups'),
        where('members', 'array-contains', uid)
      );
      const unsubGroups = onSnapshot(groupsQuery, (snap) => {
        let total = 0;
        snap.forEach((d) => {
          const counts = d.data()['unreadCounts'] as Record<string, number> | undefined;
          if (Number(counts?.[uid] || 0) > 0) {
            total += 1;
          }
        });
        this.unreadGroups.set(total);
      });

      // 3. Nombre d'appels manqués non vus
      const callsQuery = query(
        collection(firestoreDb, 'calls'),
        where('calleeUid', '==', uid)
      );
      const unsubCalls = onSnapshot(callsQuery, (snap) => {
        let total = 0;
        snap.forEach((d) => {
          const data = d.data();
          if (data['direction'] === 'missed' && data['seenByCallee'] === false) {
            total += 1;
          }
        });
        this.unreadCalls.set(total);
      });

      onCleanup(() => {
        unsubChats();
        unsubGroups();
        unsubCalls();
      });
    });
  }

  formatBadge(count: number): string {
    return count > 99 ? '99+' : String(count);
  }

  onOpenCalls(): void {
    const uid = this.authService.currentUser()?.uid;
    if (uid && this.unreadCalls() > 0) {
      this.callService.markMissedCallsAsSeen(uid);
    }
  }
}