import { Component, computed, effect, inject, signal, OnDestroy } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  Unsubscribe,
  where,
} from 'firebase/firestore';
import { ChatActivity, Firestore } from '../../core/services/firestore';
import { firestoreDb } from '../../core/firebase.config';
import { AuthService } from '../../core/services/auth';
import { SearchService } from '../../core/services/search';
import { NotificationService } from '../../core/services/notification';
import { ChatListItem } from '../../shared/components/chat-list-item/chat-list-item';

interface DiscussionItem {
  id: string;
  name: string;
  avatar: string;
  photoUrl?: string | null;
  ordiNumber?: string;
  lastMessage: string;
  lastMessageIsMine: boolean;
  lastMessageStatus?: 'sending' | 'sent' | 'delivered' | 'read';
  time: string;
  updatedAtMs: number;
  unreadCount: number;
  isFavorite: boolean;
  isTyping: boolean;
  activity?: ChatActivity;
}

interface CachedUser {
  username: string;
  photoUrl: string | null;
  ordiNumber: string;
}

@Component({
  selector: 'app-discussions',
  standalone: true,
  imports: [RouterLink, ChatListItem],
  templateUrl: './discussions.html',
  styleUrl: './discussions.scss',
})
export class Discussions implements OnDestroy {
  private router = inject(Router);
  private authService = inject(AuthService);
  private searchService = inject(SearchService);
  private firestore = inject(Firestore);
  private notif = inject(NotificationService);

  private lastKnownTimestamps = new Map<string, string>();
  private isFirstLoad = true;
  private unsub: Unsubscribe | null = null;
  private userCache = new Map<string, CachedUser>();

  discussions = signal<DiscussionItem[]>([]);
  isLoading = signal(true);

  constructor() {
    effect(() => {
      const myUid = this.authService.userProfile()?.uid;
      this.unsub?.();
      if (!myUid) {
        this.discussions.set([]);
        this.isLoading.set(false);
        return;
      }

      // Demande la permission de notification dès que l'utilisateur est connecté
      this.notif.requestPermission();

      const q = query(
        collection(firestoreDb, 'chats'),
        where('participants', 'array-contains', myUid)
      );

      this.unsub = onSnapshot(q, async (snap) => {
        const items: DiscussionItem[] = [];

        for (const chatDoc of snap.docs) {
          const data = chatDoc.data();
          const chatId = chatDoc.id;

          if (data['lastMessageSenderUid'] !== myUid && data['lastMessageStatus'] === 'sent') {
            this.firestore.markChatAsDelivered(chatId, myUid);
          }

          // Ignore les groupes ici (ils sont dans l'onglet Groupes)
          if (!chatId.includes('_')) continue;

          const participants: string[] = Array.isArray(data['participants'])
            ? data['participants']
            : chatId.split('_');
          const otherUid = participants.find((uid) => uid !== myUid);
          if (!otherUid) continue;

          const otherUser = await this.getUserInfo(otherUid);
          const updatedAtMs = data['updatedAt']?.toMillis?.() ?? 0;

          // Déclenche la notification si un nouveau message arrive d'un contact
          const msgKey = `${updatedAtMs}_${data['lastMessage'] || ''}`;
          const prevKey = this.lastKnownTimestamps.get(chatId);
          if (
            !this.isFirstLoad &&
            prevKey !== msgKey &&
            data['lastMessageSenderUid'] !== myUid
          ) {
            this.notif.notifyNewMessage({
              chatId,
              senderName: otherUser.username,
              messageText: data['lastMessage'] || 'Nouveau message',
              senderPhoto: otherUser.photoUrl,
            });
          }
          this.lastKnownTimestamps.set(chatId, msgKey);

          const unreadCounts = data['unreadCounts'] || {};
          const typingMap = data['typing'] || {};
          const activityMap = data['activity'] || {};
          const isTyping = Boolean(typingMap[otherUid]);
          const activity: ChatActivity =
            (activityMap[otherUid] as ChatActivity) || (isTyping ? 'typing' : null);

          items.push({
            id: chatId,
            name: otherUser.username,
            avatar: otherUser.username.charAt(0).toUpperCase(),
            photoUrl: otherUser.photoUrl,
            ordiNumber: otherUser.ordiNumber,
            lastMessage: data['lastMessage'] || '',
            lastMessageIsMine: data['lastMessageSenderUid'] === myUid,
            lastMessageStatus: data['lastMessageStatus'] || 'sent',
            time: data['lastMessageTime'] || '',
            updatedAtMs,
            unreadCount: Number(unreadCounts[myUid] || 0),
            isFavorite: false,
            isTyping,
            activity,
          });
        }

        // Plus récent en haut
        items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        this.discussions.set(items);
        this.isFirstLoad = false;
        this.isLoading.set(false);
      });
    });
  }

  private async getUserInfo(uid: string): Promise<CachedUser> {
    const cached = this.userCache.get(uid);
    if (cached) return cached;

    const snap = await getDoc(doc(firestoreDb, 'users', uid));
    const data = snap.exists() ? snap.data() : {};
    const info: CachedUser = {
      username: data['username'] || 'Utilisateur',
      photoUrl: data['photoUrl'] || null,
      ordiNumber: data['ordiNumber'] || '',
    };
    this.userCache.set(uid, info);
    return info;
  }

  filteredDiscussions = computed(() => {
    let list = this.discussions();
    const q = this.searchService.query().trim().toLowerCase();

    if (this.searchService.isSearchOpen()) {
      if (this.searchService.searchType() === 'unread') {
        list = list.filter((d) => d.unreadCount > 0);
      }
      if (q) {
        list = list.filter(
          (d) =>
            d.name.toLowerCase().includes(q) ||
            (d.ordiNumber && d.ordiNumber.includes(q)) ||
            d.lastMessage.toLowerCase().includes(q)
        );
      }
      return list;
    }

    const filter = this.searchService.activeFilter();
    if (filter === 'unread') return list.filter((d) => d.unreadCount > 0);
    if (filter === 'favorites') return list.filter((d) => d.isFavorite);
    return list;
  });

  openChat(id: string) {
    this.router.navigate(['/chat', id]);
  }

  ngOnDestroy(): void {
    this.unsub?.();
  }
}