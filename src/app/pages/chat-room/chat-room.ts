import { Component, computed, effect, inject, signal, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firestoreDb } from '../../core/firebase.config';
import { AuthService } from '../../core/services/auth';
import { Drive } from '../../core/services/drive';
import { ChatMessage,ChatActivity, Firestore } from '../../core/services/firestore';
import { ChatHeader } from './components/chat-header/chat-header';
import { ChatBody } from './components/chat-body/chat-body';
import { ChatFooter } from './components/chat-footer/chat-footer';
import { doc, getDoc, onSnapshot, Unsubscribe } from 'firebase/firestore';


@Component({
  selector: 'app-chat-room',
  standalone: true,
  imports: [ChatHeader, ChatBody, ChatFooter],
  templateUrl: './chat-room.html',
  styleUrl: './chat-room.scss',
})
export class ChatRoom implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  authService = inject(AuthService);
  private drive = inject(Drive);
  private firestore = inject(Firestore);

  chatId = signal(this.route.snapshot.paramMap.get('id') || 'contact');
  contactName = signal('Chargement...');
  contactPhoto = signal<string | null>(null);
  contactSubtitle = signal('');

  replyingTo = signal<ChatMessage | null>(null);

  messages = signal<ChatMessage[]>([]);
  pendingMessages = signal<ChatMessage[]>([]);
  allMessages = computed(() => [...this.messages(), ...this.pendingMessages()]);

  isUploading = signal(false);
  private unsubscribeMessages: Unsubscribe | null = null;
  private markedReadIds = new Set<string>();


  isContactTyping = signal(false);

  private unsubscribeTyping?: () => void;

  constructor() {
    effect(() => {
      const list = this.messages();
      const myUid = this.authService.userProfile()?.uid;
      if (!myUid) return;

      // Remet la pastille verte à 0 pour cette discussion
      this.firestore.resetUnreadCount(this.chatId(), myUid);

      if (list.length === 0) return;

      list.forEach((msg) => {
        if (
          msg.id &&
          msg.senderUid !== myUid &&
          msg.status !== 'read' &&
          !this.markedReadIds.has(msg.id)
        ) {
          this.markedReadIds.add(msg.id);
          this.firestore.markAsRead(this.chatId(), msg.id).catch((err) => {
            this.markedReadIds.delete(msg.id);
            console.error('Erreur passage en lu :', err);
          });
        }
      });
    });
  }

  async ngOnInit(): Promise<void> {
    this.unsubscribeMessages = this.firestore.listenToMessages(this.chatId(), (list) => {
      this.messages.set(list);
    });
    await this.loadRealContactInfo();
  }

  private async loadRealContactInfo() {
    const id = this.chatId();
    const myUid = this.authService.userProfile()?.uid;

    if (id.includes('_') && myUid) {
      const otherUid = id.split('_').find((uid) => uid !== myUid);
      if (otherUid) {
        this.listenToTyping(this.chatId(), otherUid);
        const snap = await getDoc(doc(firestoreDb, 'users', otherUid));
        if (snap.exists()) {
          const data = snap.data();
          this.contactName.set(data['username'] || 'Utilisateur');
          this.contactPhoto.set(data['photoUrl'] || null);
          this.contactSubtitle.set(data['ordiNumber'] ? `OrdiApp : ${data['ordiNumber']}` : '');
          return;
        }
      }
    }

    const groupSnap = await getDoc(doc(firestoreDb, 'groups', id));
    if (groupSnap.exists()) {
      const data = groupSnap.data();
      this.contactName.set(data['name'] || 'Groupe');
      this.contactPhoto.set(data['photoUrl'] || null);
      const count = Array.isArray(data['members']) ? data['members'].length : 0;
      this.contactSubtitle.set(count > 0 ? `${count} membres` : '');
      return;
    }

    this.contactName.set(id);
  }
  private getCurrentTime(): string {
    return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  private removePending(tempId: string) {
    this.pendingMessages.update((list) => list.filter((m) => m.id !== tempId));
  }

  goBack() {
    this.router.navigate(['/discussions']);
  }

  startCall(type: 'audio' | 'video') {
    this.router.navigate(['/call', this.chatId()], {
      queryParams: { type, name: this.contactName() },
    });
  }

  async handleSendText(text: string) {
    const user = this.authService.userProfile();
    if (!user) return;

    const reply = this.replyingTo();
    this.replyingTo.set(null);

    const tempId = `temp_${Date.now()}`;
    const payload: Omit<ChatMessage, 'id'> = {
      senderUid: user.uid,
      senderName: user.username,
      type: 'text',
      text,
      time: this.getCurrentTime(),
      status: 'sending',
      ...(reply
        ? {
          replyTo: {
            author: reply.senderName,
            text:
              reply.text ||
              (reply.type === 'image'
                ? 'Photo'
                : reply.type === 'audio'
                  ? 'Message vocal'
                  : reply.fileName || 'Document'),
          },
        }
        : {}),
    };

    // 1. Affichage immédiat à 0 ms (horloge)
    this.pendingMessages.update((list) => [...list, { id: tempId, ...payload }]);

    // 2. Envoi en arrière-plan vers Firestore -> passe à 1 coche ('sent')
    try {
      this.removePending(tempId);
      await this.firestore.sendMessage(this.chatId(), payload);
    } finally {
    }
  }

  async handleSendFile(payload: { file: File; subFolder: 'Medias' | 'Documents' }) {
    const user = this.authService.userProfile();
    if (!user?.driveFolderId) return;
    if (payload.subFolder === 'Documents' && payload.file.size > 7 * 1024 * 1024) {
      alert('Le document dépasse la limite de 7 Mo.');
      return;
    }

    const tempId = `temp_${Date.now()}`;
    const localUrl = URL.createObjectURL(payload.file);
    const time = this.getCurrentTime();
    const type = payload.subFolder === 'Medias' ? 'image' : 'document';

    // 1. Affichage immédiat à 0 ms (horloge)
    this.pendingMessages.update((list) => [
      ...list,
      {
        id: tempId,
        senderUid: user.uid,
        senderName: user.username,
        type,
        mediaUrl: localUrl,
        fileName: payload.file.name,
        time,
        status: 'sending',
      },
    ]);

    // 2. Upload Drive + enregistrement Firestore en arrière-plan
    this.isUploading.set(true);
    try {
      const uploaded = await this.drive.uploadFile(user.driveFolderId, payload.subFolder, payload.file);
      this.removePending(tempId);
      if (uploaded) {
        await this.firestore.sendMessage(this.chatId(), {
          senderUid: user.uid,
          senderName: user.username,
          type,
          mediaUrl: uploaded.url,
          fileName: payload.file.name,
          time,
          status: 'sent',
        });
      }
    } finally {
      URL.revokeObjectURL(localUrl);
      this.isUploading.set(false);
    }
  }

  private fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  }

  async handleSendVoice(payload: { file: File; duration: string }) {
    const user = this.authService.userProfile();
    if (!user) return;

    const tempId = `temp_${Date.now()}`;
    const localUrl = URL.createObjectURL(payload.file);
    const time = this.getCurrentTime();

    // 1. Affichage immédiat à 0 ms (horloge)
    this.pendingMessages.update((list) => [
      ...list,
      {
        id: tempId,
        senderUid: user.uid,
        senderName: user.username,
        type: 'audio',
        mediaUrl: localUrl,
        audioDuration: payload.duration,
        time,
        status: 'sending',
      },
    ]);

    // 2. Envoi direct dans Firestore (instantané, sans attendre Apps Script)
    this.isUploading.set(true);
    try {
      const dataUrl = await this.fileToDataUrl(payload.file);

      // Firestore accepte jusqu'à 1 Mo par document (~900 Ko en base64 = ~2 min de vocal)
      if (dataUrl.length < 900_000) {
        await this.firestore.sendMessage(this.chatId(), {
          senderUid: user.uid,
          senderName: user.username,
          type: 'audio',
          mediaUrl: dataUrl,
          audioDuration: payload.duration,
          time,
          status: 'sent',
        });

        // Sauvegarde silencieuse sur Drive en arrière-plan (ne bloque pas l'envoi)
        if (user.driveFolderId) {
          this.drive.uploadFile(user.driveFolderId, 'Vocaux', payload.file).catch(() => { });
        }
      } else {
        // Vocal très long (> 2 min) : passage par Drive
        if (!user.driveFolderId) {
          alert('Vocal trop long pour un envoi direct.');
          return;
        }
        const uploaded = await this.drive.uploadFile(user.driveFolderId, 'Vocaux', payload.file);
        if (!uploaded) {
          alert('Échec de l’envoi du vocal vers Google Drive.');
          return;
        }
        await this.firestore.sendMessage(this.chatId(), {
          senderUid: user.uid,
          senderName: user.username,
          type: 'audio',
          mediaUrl: uploaded.url,
          audioDuration: payload.duration,
          time,
          status: 'sent',
        });
      }
    } catch (err) {
      console.error('Erreur envoi vocal :', err);
      alert('Erreur lors de l’envoi du vocal.');
    } finally {
      this.removePending(tempId);
      URL.revokeObjectURL(localUrl);
      this.isUploading.set(false);
    }
  }
  openContactProfile() {
    this.router.navigate(['/contact', this.chatId()]);
  }

  onActivityChange(activity: ChatActivity) {
    const uid = this.authService.userProfile()?.uid;
    if (uid) {
      this.firestore.setActivityStatus(this.chatId(), uid, activity);
    }
  }

  private listenToTyping(chatId: string, otherUid: string) {
    this.unsubscribeTyping?.();
    const chatRef = doc(firestoreDb, 'chats', chatId);
    this.unsubscribeTyping = onSnapshot(chatRef, (snap) => {
      const typingMap = snap.data()?.['typing'] || {};
      this.isContactTyping.set(Boolean(typingMap[otherUid]));
    });
  }

  ngOnDestroy() {
    this.unsubscribeMessages?.();
    this.unsubscribeTyping?.();
    this.onActivityChange(null);
  }
}