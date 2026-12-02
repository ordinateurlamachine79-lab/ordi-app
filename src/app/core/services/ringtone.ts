import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class RingtoneService {
    private audioCtx: AudioContext | null = null;
    private ringInterval: ReturnType<typeof setInterval> | null = null;

    // Sonnerie d'appel ENTRANT (chez le destinataire) + vibration
    startIncomingRing(): void {
        this.stop();
        const playPattern = () => {
            this.playTone(740, 0.25);
            setTimeout(() => this.playTone(880, 0.25), 280);
            if ('vibrate' in navigator) {
                navigator.vibrate([400, 200, 400]);
            }
        };
        playPattern();
        this.ringInterval = setInterval(playPattern, 2000);
    }

    // Tonalité d'appel SORTANT (chez l'appelant)
    startOutgoingRing(): void {
        this.stop();
        const playRingback = () => this.playTone(440, 1.0, 0.12);
        playRingback();
        this.ringInterval = setInterval(playRingback, 3000);
    }

    // Coupe tout (quand on décroche, refuse ou raccroche)
    stop(): void {
        if (this.ringInterval) {
            clearInterval(this.ringInterval);
            this.ringInterval = null;
        }
        if ('vibrate' in navigator) {
            navigator.vibrate(0);
        }
        if (this.audioCtx) {
            this.audioCtx.close().catch(() => { });
            this.audioCtx = null;
        }
    }

    private playTone(freq: number, durationSec: number, volume = 0.22): void {
        try {
            const AudioCtx =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return;

            if (!this.audioCtx) this.audioCtx = new AudioCtx();
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();

            osc.type = 'sine';
            osc.frequency.value = freq;
            gain.gain.value = volume;

            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            osc.start();
            osc.stop(this.audioCtx.currentTime + durationSec);
        } catch {
            // Bloqué si le navigateur attend une interaction utilisateur
        }
    }
}