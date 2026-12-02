import { Component, OnDestroy, inject, input, output, signal } from '@angular/core';
import { ChatMessage } from '../../../../core/services/firestore';
import { Drive } from '../../../../core/services/drive';

@Component({
  selector: 'app-chat-body',
  standalone: true,
  templateUrl: './chat-body.html',
  styleUrl: './chat-body.scss',
})
export class ChatBody implements OnDestroy {
  messages = input.required<ChatMessage[]>();
  currentUserId = input<string>('');
  contactName = input<string>('');
  contactPhoto = input<string | null>(null);

  currentUserPhoto = input<string | null>(null);
  currentUserName = input<string>('');
  isContactTyping = input<boolean>(false);

  replySelect = output<ChatMessage>();
  bodyClick = output<void>();

  private drive = inject(Drive);

  // Lecteur vocal personnalisé
  private audioPlayer: HTMLAudioElement | null = null;
  playingId = signal<string | null>(null);
  audioProgress = signal<number>(0);
  currentAudioTime = signal<string>('');

  private isLoadingAudio = false;

  // Hauteurs des barres d'onde (style WhatsApp)
  readonly waveBars = [
    28, 45, 70, 35, 85, 60, 40, 95, 55, 30, 75, 90, 50, 35, 80,
    65, 45, 95, 70, 40, 85, 55, 30, 60, 75, 45, 35, 50,
  ];

  isMe(msg: ChatMessage): boolean {
    return msg.senderUid === this.currentUserId();
  }


  async toggleVoice(msg: ChatMessage): Promise<void> {
    if (!msg.id || !msg.mediaUrl || this.isLoadingAudio) return;

    if (this.playingId() === msg.id && this.audioPlayer) {
      this.audioPlayer.pause();
      this.playingId.set(null);
      return;
    }

    this.stopAudio();

    // Créer l'élément Audio tout de suite dans le clic utilisateur (évite le blocage navigateur)
    const audio = new Audio();
    this.audioPlayer = audio;
    this.playingId.set(msg.id);
    this.audioProgress.set(0);

    let playUrl = msg.mediaUrl;
    if (!playUrl.startsWith('blob:') && !playUrl.startsWith('data:')) {
      this.isLoadingAudio = true;
      try {
        const blobUrl = await this.drive.getAudioBlobUrl(playUrl);
        if (!blobUrl) {
          console.error('Impossible de charger le vocal depuis Drive :', playUrl);
          this.stopAudio();
          return;
        }
        playUrl = blobUrl;
      } finally {
        this.isLoadingAudio = false;
      }
    }

    // Si l'utilisateur a stoppé ou changé de vocal pendant le chargement
    if (this.audioPlayer !== audio) return;

    const parseDuration = (d?: string): number => {
      if (!d) return 0;
      const [m, s] = d.split(':').map(Number);
      return (m || 0) * 60 + (s || 0);
    };
    const fallbackDuration = parseDuration(msg.audioDuration);

    audio.ontimeupdate = () => {
      const total = audio.duration && isFinite(audio.duration) ? audio.duration : fallbackDuration;
      if (total > 0) {
        this.audioProgress.set(Math.min(100, (audio.currentTime / total) * 100));
      }
      this.currentAudioTime.set(this.formatSeconds(audio.currentTime));
    };

    audio.onended = () => {
      this.playingId.set(null);
      this.audioProgress.set(0);
      this.currentAudioTime.set('');
    };

    audio.onerror = (e) => {
      console.error('Erreur lecture audio :', e);
      this.stopAudio();
    };

    audio.src = playUrl;
    audio.play().catch((err) => {
      console.error('audio.play() bloqué :', err);
      this.stopAudio();
    });
  }

  private formatSeconds(sec: number): string {
    const s = Math.floor(sec || 0);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  private stopAudio(): void {
    if (this.audioPlayer) {
      this.audioPlayer.pause();
      this.audioPlayer = null;
    }
    this.playingId.set(null);
    this.audioProgress.set(0);
    this.currentAudioTime.set('');
  }

  ngOnDestroy(): void {
    this.stopAudio();
  }
}