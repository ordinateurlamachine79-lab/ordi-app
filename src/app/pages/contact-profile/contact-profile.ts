import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { doc, getDoc } from 'firebase/firestore';
import { firestoreDb } from '../../core/firebase.config';
import { AuthService } from '../../core/services/auth';
import { ChatMessage, Firestore } from '../../core/services/firestore';
import { ProfileHero } from './components/profile-hero/profile-hero';
import { ProfileMediaPreview } from './components/profile-media-preview/profile-media-preview';
import { ProfileSettings } from './components/profile-settings/profile-settings';
import { ProfileActions } from './components/profile-actions/profile-actions';
import { ProfileStorage } from './components/profile-storage/profile-storage';
import { ProfileNotifications } from './components/profile-notifications/profile-notifications';
import { GroupMemberItem, ProfileMembers } from './components/profile-members/profile-members';
@Component({
  selector: 'app-contact-profile',
  standalone: true,
  imports: [
    ProfileHero,
    ProfileMediaPreview,
    ProfileMembers,
    ProfileSettings,
    ProfileActions,
    ProfileStorage,
    ProfileNotifications,
  ],
  templateUrl: './contact-profile.html',
  styleUrl: './contact-profile.scss',
})
export class ContactProfile implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authService = inject(AuthService);
  private firestore = inject(Firestore);

  isGroup = signal(false);
  groupMembers = signal<GroupMemberItem[]>([]);

  chatId = signal(this.route.snapshot.paramMap.get('id') || '');
  contactName = signal('Chargement...');
  contactPhoto = signal<string | null>(null);
  contactNumber = signal('');
  lastSeen = signal('En ligne récemment');

  activeView = signal<'main' | 'storage' | 'notifications'>('main');
  isChatLocked = signal(false);
  isLockModalOpen = signal(false);
  isFavorite = signal(false);
  mediaMessages = signal<ChatMessage[]>([]);

  async ngOnInit(): Promise<void> {
    await this.loadContactInfo();
    this.firestore.listenToMessages(this.chatId(), (msgs) => {
      this.mediaMessages.set(
        msgs.filter((m) => m.type === 'image' || m.type === 'audio' || m.type === 'document')
      );
    });
  }

  private async loadContactInfo() {
    const id = this.chatId();
    const myUid = this.authService.userProfile()?.uid;

    if (id.includes('_') && myUid) {
      const otherUid = id.split('_').find((uid) => uid !== myUid);
      if (otherUid) {
        const snap = await getDoc(doc(firestoreDb, 'users', otherUid));
        if (snap.exists()) {
          const data = snap.data();
          this.contactName.set(data['username'] || 'Utilisateur');
          this.contactPhoto.set(data['photoUrl'] || null);
          this.contactNumber.set(data['ordiNumber'] ? `OrdiApp : ${data['ordiNumber']}` : '');
          return;
        }
      }
    }

    const groupSnap = await getDoc(doc(firestoreDb, 'groups', id));
    if (groupSnap.exists()) {
      this.isGroup.set(true);
      const data = groupSnap.data();
      this.contactName.set(data['name'] || 'Groupe');
      this.contactPhoto.set(data['photoUrl'] || null);
      const memberUids: string[] = Array.isArray(data['members']) ? data['members'] : [];
      const adminUid: string = data['createdBy'] || memberUids[0] || '';
      this.contactNumber.set(`${memberUids.length} membres`);

      const loadedMembers = await Promise.all(
        memberUids.map(async (uid) => {
          const uSnap = await getDoc(doc(firestoreDb, 'users', uid));
          const uData = uSnap.exists() ? uSnap.data() : {};
          return {
            uid,
            name: uData['username'] || 'Utilisateur',
            photoUrl: uData['photoUrl'] || null,
            ordiNumber: uData['ordiNumber'] || '',
            isMe: uid === myUid,
            isAdmin: uid === adminUid,
          } as GroupMemberItem;
        })
      );

      // Placer "Vous" en premier dans la liste
      loadedMembers.sort((a, b) => (a.isMe ? -1 : b.isMe ? 1 : 0));
      this.groupMembers.set(loadedMembers);
    }
  }

  goBackToChat() {
    this.router.navigate(['/chat', this.chatId()]);
  }

  startCall(type: 'audio' | 'video') {
    this.router.navigate(['/call', this.chatId()], {
      queryParams: { type, name: this.contactName() },
    });
  }

  onToggleLock() {
    if (!this.isChatLocked()) this.isLockModalOpen.set(true);
    else this.isChatLocked.set(false);
  }

  confirmLock() {
    this.isChatLocked.set(true);
    this.isLockModalOpen.set(false);
  }

  createGroupWithContact() {
    this.router.navigate(['/select-contact'], { queryParams: { mode: 'group' } });
  }
}