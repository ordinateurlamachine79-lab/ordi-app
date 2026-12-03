import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
    collection,
    doc,
    getDoc,
    onSnapshot,
    query,
    Unsubscribe,
    where,
} from 'firebase/firestore';
import { firestoreDb } from '../firebase.config';

export interface InAppNotification {
    chatId: string;
    senderName: string;
    messageText: string;
    senderPhoto?: string | null;
}

@Injectable({
    providedIn: 'root',
})
export class NotificationService {
    private router = inject(Router);

    activeBanner = signal<InAppNotification | null>(null);

    private chatsUnsub: Unsubscribe | null = null;
    private groupsUnsub: Unsubscribe | null = null;
    private listeningUid: string | null = null;
    private initializedChats = false;
    private initializedGroups = false;
    private knownKeys = new Map<string, string>();
    private userCache = new Map<string, { username: string; photoUrl: string | null }>();

    private audioCtx: AudioContext | null = null;
    private bannerTimer: ReturnType<typeof setTimeout> | null = null;
    private nativeReady = false;

    constructor() {
        this.setupAudioUnlock();
    }

    private setupAudioUnlock(): void {
        const unlock = () => {
            try {
                const AudioCtx =
                    window.AudioContext ||
                    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
                if (!AudioCtx) return;
                if (!this.audioCtx) this.audioCtx = new AudioCtx();
                if (this.audioCtx.state === 'suspended') {
                    this.audioCtx.resume().catch(() => { });
                }
            } catch {
                // Ignoré si audio indisponible
            }
        };
        window.addEventListener('pointerdown', unlock, { once: true });
        window.addEventListener('keydown', unlock, { once: true });
    }

    async requestPermission(): Promise<void> {
        if (Capacitor.isNativePlatform()) {
            await this.initNativeNotifications();
            return;
        }

        if ('Notification' in window && Notification.permission === 'default') {
            await Notification.requestPermission().catch(() => { });
        }
    }

    private async initNativeNotifications(): Promise<void> {
        if (this.nativeReady) return;
        try {
            const perm = await LocalNotifications.requestPermissions();
            if (perm.display !== 'granted') return;

            await LocalNotifications.createChannel({
                id: 'ordiapp_messages',
                name: 'Messages OrdiApp',
                description: 'Notifications des nouveaux messages et groupes',
                importance: 5, // Haute priorité : bannière flottante + sonnerie Android
                visibility: 1,
                vibration: true,
            });

            await LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
                const extra = action.notification.extra as { chatId?: string } | undefined;
                if (extra?.chatId) {
                    this.router.navigate(['/chat', extra.chatId]);
                }
            });

            this.nativeReady = true;
        } catch (err) {
            console.error('Erreur init LocalNotifications :', err);
        }
    }

    // Écoute globale lancée depuis app.ts dès la connexion
    startListening(myUid: string): void {
        if (this.listeningUid === myUid) return;
        this.stopListening();

        this.listeningUid = myUid;
        this.initializedChats = false;
        this.initializedGroups = false;
        this.knownKeys.clear();
        this.requestPermission();

        // 1. Discussions privées
        const chatsQuery = query(
            collection(firestoreDb, 'chats'),
            where('participants', 'array-contains', myUid)
        );
        this.chatsUnsub = onSnapshot(chatsQuery, async (snap) => {
            for (const chatDoc of snap.docs) {
                const chatId = chatDoc.id;
                if (!chatId.includes('_')) continue;

                const data = chatDoc.data();
                const updatedAtMs = data['updatedAt']?.toMillis?.() ?? 0;
                const lastMessage = String(data['lastMessage'] || '');
                const msgKey = `${updatedAtMs}_${lastMessage}_${data['lastMessageTime'] || ''}`;
                const prevKey = this.knownKeys.get(chatId);
                this.knownKeys.set(chatId, msgKey);

                if (
                    !this.initializedChats ||
                    !lastMessage ||
                    prevKey === msgKey ||
                    data['lastMessageSenderUid'] === myUid
                ) {
                    continue;
                }

                const participants: string[] = Array.isArray(data['participants'])
                    ? data['participants']
                    : chatId.split('_');
                const otherUid = participants.find((uid) => uid !== myUid);
                const sender = otherUid
                    ? await this.getUserInfo(otherUid)
                    : { username: 'OrdiApp', photoUrl: null };

                this.notifyNewMessage({
                    chatId,
                    senderName: sender.username,
                    messageText: lastMessage,
                    senderPhoto: sender.photoUrl,
                });
            }
            this.initializedChats = true;
        });

        // 2. Groupes
        const groupsQuery = query(
            collection(firestoreDb, 'groups'),
            where('members', 'array-contains', myUid)
        );
        this.groupsUnsub = onSnapshot(groupsQuery, (snap) => {
            for (const groupDoc of snap.docs) {
                const groupId = groupDoc.id;
                const data = groupDoc.data();
                const updatedAtMs = data['updatedAt']?.toMillis?.() ?? 0;
                const lastMessage = String(data['lastMessage'] || '');
                const msgKey = `${updatedAtMs}_${lastMessage}_${data['time'] || ''}`;
                const keyId = `group_${groupId}`;
                const prevKey = this.knownKeys.get(keyId);
                this.knownKeys.set(keyId, msgKey);

                if (
                    !this.initializedGroups ||
                    !lastMessage ||
                    prevKey === msgKey ||
                    data['lastMessageSenderUid'] === myUid
                ) {
                    continue;
                }

                this.notifyNewMessage({
                    chatId: groupId,
                    senderName: data['name'] || 'Groupe',
                    messageText: lastMessage,
                    senderPhoto: data['photoUrl'] || null,
                });
            }
            this.initializedGroups = true;
        });
    }

    stopListening(): void {
        this.chatsUnsub?.();
        this.groupsUnsub?.();
        this.chatsUnsub = null;
        this.groupsUnsub = null;
        this.listeningUid = null;
        this.initializedChats = false;
        this.initializedGroups = false;
        this.knownKeys.clear();
        this.dismissBanner();
    }

    dismissBanner(): void {
        if (this.bannerTimer) {
            clearTimeout(this.bannerTimer);
            this.bannerTimer = null;
        }
        this.activeBanner.set(null);
    }

    async notifyNewMessage(params: InAppNotification): Promise<void> {
        // Ne pas notifier si on est déjà dans cette discussion avec l'écran actif
        const isViewingThisChat =
            this.router.url.includes(`/chat/${params.chatId}`) &&
            document.visibilityState === 'visible';
        if (isViewingThisChat) return;

        // 1. Sonnerie + vibration immédiates
        this.playNotificationSound();
        if ('vibrate' in navigator) {
            navigator.vibrate([150, 80, 150]);
        }

        // 2. Bannière flottante style WhatsApp quand l'utilisateur est dans l'app
        if (document.visibilityState === 'visible') {
            this.showInAppBanner(params);
        }

        // 3. Notification système native Android (APK)
        if (Capacitor.isNativePlatform()) {
            if (!this.nativeReady) {
                await this.initNativeNotifications();
            }
            try {
                await LocalNotifications.schedule({
                    notifications: [
                        {
                            id: Math.floor(Date.now() % 2147483647),
                            title: params.senderName,
                            body: params.messageText || 'Nouveau message',
                            channelId: 'ordiapp_messages',
                            extra: { chatId: params.chatId },
                        },
                    ],
                });
            } catch (err) {
                console.error('Erreur affichage notif Android :', err);
            }
            return;
        }

        // 4. Notification système navigateur (Web)
        if ('Notification' in window && Notification.permission === 'granted') {
            const notif = new Notification(params.senderName, {
                body: params.messageText || 'Nouveau message',
                icon: params.senderPhoto || '/favicon.ico',
                tag: params.chatId,
            });

            notif.onclick = () => {
                window.focus();
                this.router.navigate(['/chat', params.chatId]);
                notif.close();
            };
        }
    }

    private showInAppBanner(params: InAppNotification): void {
        this.dismissBanner();
        this.activeBanner.set(params);
        this.bannerTimer = setTimeout(() => {
            this.activeBanner.set(null);
            this.bannerTimer = null;
        }, 4500);
    }

    // Double tintement clair style messagerie
    private playNotificationSound(): void {
        try {
            const AudioCtx =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return;

            if (!this.audioCtx) this.audioCtx = new AudioCtx();
            if (this.audioCtx.state === 'suspended') {
                this.audioCtx.resume().catch(() => { });
            }

            const now = this.audioCtx.currentTime;
            const playChime = (startOffset: number, freq: number, duration: number) => {
                if (!this.audioCtx) return;
                const osc = this.audioCtx.createOscillator();
                const gain = this.audioCtx.createGain();

                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now + startOffset);

                gain.gain.setValueAtTime(0.001, now + startOffset);
                gain.gain.linearRampToValueAtTime(0.28, now + startOffset + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);

                osc.connect(gain);
                gain.connect(this.audioCtx.destination);
                osc.start(now + startOffset);
                osc.stop(now + startOffset + duration);
            };

            playChime(0, 880, 0.14);
            playChime(0.13, 1174.66, 0.22);
        } catch {
            // Ignoré si le navigateur bloque encore l'audio
        }
    }

    private async getUserInfo(
        uid: string
    ): Promise<{ username: string; photoUrl: string | null }> {
        const cached = this.userCache.get(uid);
        if (cached) return cached;

        try {
            const snap = await getDoc(doc(firestoreDb, 'users', uid));
            const data = snap.exists() ? snap.data() : {};
            const info = {
                username: data['username'] || 'Utilisateur',
                photoUrl: data['photoUrl'] || null,
            };
            this.userCache.set(uid, info);
            return info;
        } catch {
            return { username: 'Utilisateur', photoUrl: null };
        }
    }
}