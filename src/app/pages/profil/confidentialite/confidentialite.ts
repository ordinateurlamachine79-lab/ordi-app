import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { collection, getDocs } from 'firebase/firestore';
import { firestoreDb } from '../../../core/firebase.config';
import { AuthService, BlockedContact, PrivacySettings } from '../../../core/services/auth';

type PrivacyView =
  | 'main'
  | 'presence'
  | 'photo'
  | 'infos'
  | 'links'
  | 'status'
  | 'disappearing'
  | 'groups'
  | 'calls'
  | 'contacts'
  | 'blocked'
  | 'pick-block'
  | 'advanced';

const DEFAULT_PRIVACY: PrivacySettings = {
  lastSeen: 'contacts',
  onlineStatus: 'same',
  profilePhoto: 'everyone',
  about: 'contacts',
  links: 'contacts',
  status: 'contacts',
  statusAllowShare: false,
  disappearingTimer: 'off',
  groups: 'contacts',
  silenceUnknownCalls: false,
  syncContacts: true,
  blockedUsers: [],
  blockUnknownMessages: false,
  protectCallIp: false,
  disableLinkPreviews: false,
  strictAccount: false,
};

@Component({
  selector: 'app-confidentialite',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './confidentialite.html',
  styleUrl: './confidentialite.scss',
})
export class ConfidentialiteComponent implements OnInit {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  authService = inject(AuthService);

  view = signal<PrivacyView>('main');
  privacy = signal<PrivacySettings>({ ...DEFAULT_PRIVACY });
  showDisappearingSheet = signal(false);
  loadingOverlay = signal(false);
  toastMessage = signal('');
  unblockTarget = signal<BlockedContact | null>(null);

  allUsers = signal<BlockedContact[]>([]);
  contactSearch = '';

  readonly audienceLabels: Record<string, string> = {
    everyone: 'Tout le monde',
    contacts: 'Mes contacts',
    except: 'Mes contacts sauf...',
    nobody: 'Personne',
  };

  readonly timerLabels: Record<string, string> = {
    '24h': '24 heures',
    '7d': '7 jours',
    '90d': '90 jours',
    off: 'Non',
  };

  ngOnInit(): void {
    const saved = this.authService.userProfile()?.privacy;
    if (saved) {
      this.privacy.set({ ...DEFAULT_PRIVACY, ...saved });
    }
    const section = this.route.snapshot.queryParamMap.get('section') as PrivacyView | null;
    if (section) {
      this.view.set(section);
    }
  }

  goBack(): void {
    if (this.unblockTarget()) {
      this.unblockTarget.set(null);
      return;
    }
    if (this.showDisappearingSheet()) {
      this.showDisappearingSheet.set(false);
      return;
    }
    if (this.view() === 'pick-block') {
      this.view.set('blocked');
      return;
    }
    if (this.view() === 'blocked') {
      this.view.set('contacts');
      return;
    }
    if (this.view() !== 'main') {
      this.view.set('main');
      return;
    }
    this.router.navigate(['/profil']);
  }

  async updateField<K extends keyof PrivacySettings>(key: K, value: PrivacySettings[K]): Promise<void> {
    const updated: PrivacySettings = { ...this.privacy(), [key]: value };
    this.privacy.set(updated);
    await this.authService.updateUserProfile({ privacy: updated });
  }

  openDisappearing(): void {
    this.view.set('disappearing');
    if (this.privacy().disappearingTimer === 'off') {
      this.showDisappearingSheet.set(true);
    }
  }

  async openPickBlock(): Promise<void> {
    this.view.set('pick-block');
    this.contactSearch = '';
    const myUid = this.authService.userProfile()?.uid;
    const blockedIds = new Set(this.privacy().blockedUsers.map((u) => u.uid));
    const snap = await getDocs(collection(firestoreDb, 'users'));
    const list: BlockedContact[] = [];
    snap.forEach((d) => {
      const data = d.data();
      if (d.id !== myUid && !blockedIds.has(d.id)) {
        list.push({
          uid: d.id,
          username: data['username'] || 'Utilisateur',
          ordiNumber: data['ordiNumber'] || '---',
          photoUrl: data['photoUrl'] || null,
        });
      }
    });
    this.allUsers.set(list);
  }

  filteredUsers(): BlockedContact[] {
    const q = this.contactSearch.trim().toLowerCase();
    if (!q) return this.allUsers();
    return this.allUsers().filter(
      (u) => u.username.toLowerCase().includes(q) || u.ordiNumber.includes(q)
    );
  }

  async blockUser(user: BlockedContact): Promise<void> {
    this.loadingOverlay.set(true);
    try {
      const next = [...this.privacy().blockedUsers, user];
      await this.updateField('blockedUsers', next);
      this.view.set('blocked');
      this.showToast(`${user.username} (${user.ordiNumber}) a été bloqué`);
    } finally {
      this.loadingOverlay.set(false);
    }
  }

  async confirmUnblock(): Promise<void> {
    const target = this.unblockTarget();
    if (!target) return;
    this.unblockTarget.set(null);
    this.loadingOverlay.set(true);
    try {
      const next = this.privacy().blockedUsers.filter((u) => u.uid !== target.uid);
      await this.updateField('blockedUsers', next);
      this.showToast(`${target.username} (${target.ordiNumber}) a été débloqué`);
    } finally {
      this.loadingOverlay.set(false);
    }
  }

  private showToast(msg: string): void {
    this.toastMessage.set(msg);
    setTimeout(() => this.toastMessage.set(''), 2600);
  }
}