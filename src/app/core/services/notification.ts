import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';

@Injectable({
    providedIn: 'root',
})
export class NotificationService {
    private router = inject(Router);

    async requestPermission(): Promise<void> {
        if (!('Notification' in window)) return;
        if (Notification.permission === 'default') {
            await Notification.requestPermission();
        }
    }

    notifyNewMessage(params: {
        chatId: string;
        senderName: string;
        messageText: string;
        senderPhoto?: string | null;
    }): void {
        // Ne pas notifier si on est déjà dans cette discussion ET que la fenêtre est active
        const isViewingThisChat =
            this.router.url.includes(`/chat/${params.chatId}`) &&
            document.visibilityState === 'visible';
        if (isViewingThisChat) return;

        this.playNotificationSound();

        if (!('Notification' in window) || Notification.permission !== 'granted') return;

        const notif = new Notification(params.senderName, {
            body: params.messageText || 'Nouveau message',
            icon: params.senderPhoto || '/favicon.ico',
            tag: params.chatId, // Remplace l'ancienne notif du même contact au lieu de spammer
        });

        notif.onclick = () => {
            window.focus();
            this.router.navigate(['/chat', params.chatId]);
            notif.close();
        };
    }

    // Petit son discret style messagerie (sans fichier MP3 externe)
    private playNotificationSound(): void {
        try {
            const AudioCtx =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return;

            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.12);

            gain.gain.setValueAtTime(0.15, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.18);
        } catch {
            // Bloqué tant que l'utilisateur n'a pas encore interagi avec la page
        }
    }
}