import { Component, ElementRef, OnDestroy, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { ChatMessage } from '../../../../core/services/firestore';
import { Drive } from '../../../../core/services/drive';
import { LanguageService } from '../../../../core/services/language';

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
  votePoll = output<{ messageId: string; optionId: string }>();
  toggleEvent = output<string>();

  lang = inject(LanguageService);

  scrollContainer = viewChild<ElementRef<HTMLElement>>('scrollContainer');
  private hasInitialScrolled = false;
  private isNearBottom = true;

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

  constructor() {
    effect(() => {
      const list = this.messages();
      const typing = this.isContactTyping();

      if (list.length === 0) {
        this.hasInitialScrolled = false;
        return;
      }

      const lastMsg = list[list.length - 1];
      const sentByMe = lastMsg ? this.isMe(lastMsg) : false;

      if (!this.hasInitialScrolled) {
        // Ouverture de la conversation : saut instantané sur le dernier message
        this.hasInitialScrolled = true;
        this.scrollToBottom(false);
      } else if (this.isNearBottom || sentByMe || typing) {
        // Nouveau message ou indicateur "en train d'écrire"
        this.scrollToBottom(true);
      }
    });
  }

  onScroll(): void {
    const el = this.scrollContainer()?.nativeElement;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    this.isNearBottom = distanceFromBottom < 120;
  }

  onMediaLoad(): void {
    if (this.isNearBottom) {
      this.scrollToBottom(false);
    }
  }



  resolveImageUrl(url?: string): string {
    if (!url) return '';
    // Répare les anciens liens Google Drive bloqués dans <img>
    const match = url.match(/(?:id=|\/d\/)([a-zA-Z0-9_-]{20,})/);
    if (url.includes('drive.google.com') && match?.[1]) {
      return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w1000`;
    }
    return url;
  }

  openDocument(msg: ChatMessage, event: Event): void {
    if (!msg.mediaUrl) return;
    if (msg.mediaUrl.startsWith('data:')) {
      event.preventDefault();
      const link = document.createElement('a');
      link.href = msg.mediaUrl;
      link.download = msg.fileName || 'document';
      link.click();
    }
  }




  scrollToBottom(smooth = false): void {
    setTimeout(() => {
      const el = this.scrollContainer()?.nativeElement;
      if (!el) return;
      if (smooth) {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      } else {
        el.scrollTop = el.scrollHeight;
      }
    }, 0);
  }

  isMe(msg: ChatMessage): boolean {
    return msg.senderUid === this.currentUserId();
  }

  getPollPercent(msg: ChatMessage, optionId: string): number {
    const opts = msg.poll?.options || [];
    const total = opts.reduce((sum, o) => sum + (o.votes?.length || 0), 0);
    if (total === 0) return 0;
    const target = opts.find((o) => o.id === optionId);
    return Math.round(((target?.votes?.length || 0) / total) * 100);
  }

  hasVoted(votes?: string[]): boolean {
    return Boolean(votes?.includes(this.currentUserId()));
  }

  isGoing(going?: string[]): boolean {
    return Boolean(going?.includes(this.currentUserId()));
  }

  async toggleVoice(msg: ChatMessage): Promise<void> {
    if (!msg.id || !msg.mediaUrl || this.isLoadingAudio) return;

    if (this.playingId() === msg.id && this.audioPlayer) {
      this.audioPlayer.pause();
      this.playingId.set(null);
      return;
    }

    this.stopAudio();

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