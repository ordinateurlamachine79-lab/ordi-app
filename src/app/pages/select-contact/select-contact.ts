import { Component, computed, inject, signal, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { firestoreDb } from '../../core/firebase.config';
import { AuthService } from '../../core/services/auth';
import { LanguageService } from '../../core/services/language';

interface ContactUser {
  uid: string;
  username: string;
  ordiNumber: string;
  photoUrl?: string | null;
  about?: string;
}

@Component({
  selector: 'app-select-contact',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './select-contact.html',
  styleUrl: './select-contact.scss',
})
export class SelectContact implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authService = inject(AuthService);
  lang = inject(LanguageService);

  mode = signal<'chat' | 'group' | 'call'>('chat');
  groupName = signal('');
  isCreating = signal(false);

  // Recherche par numéro à 3 chiffres
  numberInput = signal('');
  isSearching = signal(false);
  searchError = signal('');
  foundUser = signal<ContactUser | null>(null);

  // Uniquement les contacts avec qui tu as déjà eu une discussion
  recentContacts = signal<ContactUser[]>([]);
  selectedUids = signal<Set<string>>(new Set());

  async ngOnInit(): Promise<void> {
    const m = this.route.snapshot.queryParamMap.get('mode');
    if (m === 'group' || m === 'call') this.mode.set(m);

    await this.loadRecentContacts();
  }

  private async loadRecentContacts(): Promise<void> {
    const myUid = this.authService.userProfile()?.uid;
    if (!myUid) return;

    const q = query(
      collection(firestoreDb, 'chats'),
      where('participants', 'array-contains', myUid)
    );
    const snap = await getDocs(q);
    const seen = new Set<string>();
    const list: ContactUser[] = [];

    for (const chatDoc of snap.docs) {
      if (!chatDoc.id.includes('_')) continue;
      const participants: string[] = Array.isArray(chatDoc.data()['participants'])
        ? chatDoc.data()['participants']
        : chatDoc.id.split('_');
      const otherUid = participants.find((uid) => uid !== myUid);
      if (!otherUid || seen.has(otherUid)) continue;
      seen.add(otherUid);

      const userSnap = await getDoc(doc(firestoreDb, 'users', otherUid));
      if (userSnap.exists()) {
        const data = userSnap.data();
        list.push({
          uid: otherUid,
          username: data['username'] || this.lang.t('common.user'),
          ordiNumber: data['ordiNumber'] || '---',
          photoUrl: data['photoUrl'] || null,
          about: data['about'] || '',
        });
      }
    }

    list.sort((a, b) => a.username.localeCompare(b.username));
    this.recentContacts.set(list);
  }

  async findByNumber(): Promise<void> {
    const num = this.numberInput().trim();
    this.searchError.set('');
    this.foundUser.set(null);

    if (!/^\d{3}$/.test(num)) {
      this.searchError.set(this.lang.t('select.errInvalidNumber'));
      return;
    }

    const myUid = this.authService.userProfile()?.uid;
    this.isSearching.set(true);
    try {
      const q = query(
        collection(firestoreDb, 'users'),
        where('ordiNumber', '==', num)
      );
      const snap = await getDocs(q);

      if (snap.empty) {
        this.searchError.set(this.lang.t('select.errNotFound', { num }));
        return;
      }

      const userDoc = snap.docs[0];
      if (userDoc.id === myUid) {
        this.searchError.set(this.lang.t('select.errOwnNumber'));
        return;
      }

      const data = userDoc.data();
      const user: ContactUser = {
        uid: userDoc.id,
        username: data['username'] || this.lang.t('common.user'),
        ordiNumber: data['ordiNumber'] || num,
        photoUrl: data['photoUrl'] || null,
        about: data['about'] || '',
      };

      this.foundUser.set(user);

      // En mode groupe ou appel, on l'ajoute à la liste et on le coche directement
      if (this.mode() !== 'chat') {
        this.recentContacts.update((list) =>
          list.some((c) => c.uid === user.uid) ? list : [user, ...list]
        );
        this.selectedUids.update((set) => {
          const next = new Set(set);
          next.add(user.uid);
          return next;
        });
      }
    } finally {
      this.isSearching.set(false);
    }
  }

  selectedCount = computed(() => this.selectedUids().size);

  isSelected(uid: string): boolean {
    return this.selectedUids().has(uid);
  }

  onContactClick(contact: ContactUser): void {
    if (this.mode() === 'chat') {
      const myUid = this.authService.userProfile()?.uid;
      const chatId = myUid ? [myUid, contact.uid].sort().join('_') : contact.uid;
      this.router.navigate(['/chat', chatId]);
      return;
    }

    this.selectedUids.update((set) => {
      const next = new Set(set);
      if (next.has(contact.uid)) next.delete(contact.uid);
      else next.add(contact.uid);
      return next;
    });
  }

  async createGroup(): Promise<void> {
    const me = this.authService.userProfile();
    const members = Array.from(this.selectedUids());
    const name = this.groupName().trim();
    if (!me || !members.length || !name) return;

    const locale = this.lang.currentLang() === 'en' ? 'en-US' : 'fr-FR';
    this.isCreating.set(true);
    try {
      const docRef = await addDoc(collection(firestoreDb, 'groups'), {
        name,
        members: [me.uid, ...members],
        createdBy: me.uid,
        lastMessage: this.lang.t('select.groupCreated'),
        time: new Date().toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
        createdAt: serverTimestamp(),
      });
      this.router.navigate(['/chat', docRef.id]);
    } finally {
      this.isCreating.set(false);
    }
  }

  async startCall(type: 'audio' | 'video'): Promise<void> {
    const me = this.authService.userProfile();
    const selectedIds = Array.from(this.selectedUids());
    if (!me || !selectedIds.length) return;

    const chosen = this.recentContacts().filter((c) => selectedIds.includes(c.uid));
    const displayName = chosen.map((c) => c.username).join(', ');
    const chatId =
      selectedIds.length === 1
        ? [me.uid, selectedIds[0]].sort().join('_')
        : `call_${Date.now()}`;
    const locale = this.lang.currentLang() === 'en' ? 'en-US' : 'fr-FR';

    await addDoc(collection(firestoreDb, 'calls'), {
      chatId,
      name: displayName,
      participants: [me.uid, ...selectedIds],
      type,
      direction: 'outgoing',
      isGroup: selectedIds.length > 1,
      date: new Date().toLocaleString(locale, {
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
      }),
      createdAt: serverTimestamp(),
    });

    this.router.navigate(['/call', chatId], {
      queryParams: { type, name: displayName },
    });
  }

  goBack(): void {
    const target =
      this.mode() === 'group' ? '/groupes' : this.mode() === 'call' ? '/appels' : '/discussions';
    this.router.navigate([target]);
  }
}