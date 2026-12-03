import { Component, ElementRef, OnDestroy, inject, input, output, signal, viewChild } from '@angular/core';
import { ChatMessage, ChatActivity, RichMessagePayload } from '../../../../core/services/firestore';
import { FormsModule } from '@angular/forms';
import { MediaPicker } from '../media-picker/media-picker';
import { AttachmentDrawer } from '../attachment-drawer/attachment-drawer';
import { LanguageService } from '../../../../core/services/language';

@Component({
  selector: 'app-chat-footer',
  standalone: true,
  imports: [FormsModule, MediaPicker, AttachmentDrawer],
  templateUrl: './chat-footer.html',
  styleUrl: './chat-footer.scss',
})
export class ChatFooter implements OnDestroy {
  lang = inject(LanguageService);

  sendText = output<string>();
  sendFile = output<{ file: File; subFolder: 'Medias' | 'Documents' }>();
  sendVoice = output<{ file: File; duration: string }>();
  sendRichMessage = output<RichMessagePayload>();

  activityChange = output<ChatActivity>();

  msgInput = viewChild<ElementRef<HTMLInputElement>>('msgInput');
  recentMedia = input<string[]>([]);

  messageText = signal('');
  activeDrawer = signal<'none' | 'attachments' | 'emojis'>('none');
  recordingState = signal<'idle' | 'recording' | 'paused'>('idle');
  recordingSeconds = signal(0);
  isPreviewPlaying = signal(false);
  private previewAudio: HTMLAudioElement | null = null;
  private previewUrl: string | null = null;

  liveWaves = signal<number[]>([]);
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private waveInterval: ReturnType<typeof setInterval> | null = null;

  replyingTo = input<ChatMessage | null>(null);
  cancelReply = output<void>();

  typingChange = output<boolean>();
  private typingTimer: ReturnType<typeof setTimeout> | null = null;
  private isTypingSent = false;

  private timerInterval: ReturnType<typeof setInterval> | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private activeStream: MediaStream | null = null;
  private audioChunks: Blob[] = [];

  private startWaveCapture(stream: MediaStream) {
    this.stopWaveCapture();
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.audioCtx = new AudioCtx();
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => { });
      }

      const source = this.audioCtx.createMediaStreamSource(stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 64;
      source.connect(this.analyser);

      const data = new Uint8Array(this.analyser.frequencyBinCount);
      this.waveInterval = setInterval(() => {
        if (this.recordingState() !== 'recording' || !this.analyser) return;
        this.analyser.getByteFrequencyData(data);
        const avg = data.reduce((sum, v) => sum + v, 0) / data.length;
        const height = Math.max(15, Math.min(100, Math.round((avg / 140) * 100)));
        this.liveWaves.update((bars) => [...bars.slice(-31), height]);
      }, 100);
    } catch {
      // L'enregistrement continue même si l'animation des ondes échoue
    }
  }

  private stopWaveCapture() {
    if (this.waveInterval) {
      clearInterval(this.waveInterval);
      this.waveInterval = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => { });
      this.audioCtx = null;
      this.analyser = null;
    }
  }

  private createSafeRecorder(stream: MediaStream): MediaRecorder {
    const preferredTypes = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
    ];
    const supportedType =
      typeof MediaRecorder.isTypeSupported === 'function'
        ? preferredTypes.find((t) => MediaRecorder.isTypeSupported(t))
        : undefined;

    if (supportedType) {
      try {
        return new MediaRecorder(stream, { mimeType: supportedType, audioBitsPerSecond: 32000 });
      } catch {
        try {
          return new MediaRecorder(stream, { mimeType: supportedType });
        } catch {
          // Repli ci-dessous
        }
      }
    }

    return new MediaRecorder(stream);
  }

  private getCleanMimeType(rawMime?: string): string {
    const base = (rawMime || '').split(';')[0].trim().toLowerCase();
    if (base.startsWith('audio/') || base === 'video/webm') {
      return base;
    }
    return 'audio/webm';
  }

  private releaseStream() {
    this.activeStream?.getTracks().forEach((t) => t.stop());
    this.activeStream = null;
  }

  closeDrawers() {
    this.activeDrawer.set('none');
  }

  toggleDrawer(drawer: 'attachments' | 'emojis') {
    const closingEmojis = this.activeDrawer() === 'emojis' && drawer === 'emojis';
    this.activeDrawer.update((curr) => (curr === drawer ? 'none' : drawer));
    if (closingEmojis) {
      setTimeout(() => this.msgInput()?.nativeElement.focus(), 50);
    }
  }

  addEmoji(emoji: string) {
    this.messageText.update((t) => t + emoji);
    this.onInputTyping();
  }

  handleBackspace() {
    this.messageText.update((t) => {
      const chars = Array.from(t);
      chars.pop();
      return chars.join('');
    });
  }

  onSendRich(payload: RichMessagePayload) {
    this.activeDrawer.set('none');
    this.sendRichMessage.emit(payload);
  }

  onInputTyping(): void {
    if (!this.isTypingSent) {
      this.isTypingSent = true;
      this.typingChange.emit(true);
    }

    if (this.typingTimer) clearTimeout(this.typingTimer);
    this.typingTimer = setTimeout(() => {
      this.stopTyping();
    }, 2000);
  }

  private stopTyping(): void {
    if (this.typingTimer) {
      clearTimeout(this.typingTimer);
      this.typingTimer = null;
    }
    if (this.isTypingSent) {
      this.isTypingSent = false;
      this.typingChange.emit(false);
    }
  }

  onSendText() {
    const text = this.messageText().trim();
    if (!text) return;
    this.stopTyping();
    this.messageText.set('');
    this.sendText.emit(text);
  }

  onFileSelected(event: Event, subFolder: 'Medias' | 'Documents') {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.activeDrawer.set('none');
    this.sendFile.emit({ file, subFolder });
  }

  async startRecording() {
    this.activeDrawer.set('none');
    this.stopPreviewAudio();

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      alert('Enregistrement vocal non supporté sur cet appareil.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.activeStream = stream;
      this.audioChunks = [];

      const recorder = this.createSafeRecorder(stream);
      this.mediaRecorder = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          this.audioChunks.push(e.data);
        }
      };

      recorder.start(250);
      this.activityChange.emit('recording');
      this.recordingState.set('recording');
      this.recordingSeconds.set(0);
      this.liveWaves.set([]);
      this.startWaveCapture(stream);
      this.startTimer();
    } catch (err) {
      this.releaseStream();
      this.mediaRecorder = null;
      this.recordingState.set('idle');
      this.activityChange.emit(null);
      const errName = err instanceof Error ? err.name : 'Erreur inconnue';
      console.error('Erreur micro :', err);
      alert(
        errName === 'NotAllowedError'
          ? 'Autorisation du microphone refusée. Active le micro dans Infos de l’appli → Autorisations.'
          : `Impossible d’accéder au microphone (${errName}).`
      );
    }
  }

  pauseRecording() {
    try {
      if (this.mediaRecorder?.state === 'recording') {
        this.mediaRecorder.pause();
      }
    } catch {
      // Certains Android anciens ne gèrent pas pause()
    }
    this.recordingState.set('paused');
    this.stopTimer();
  }

  togglePreviewPlay() {
    if (this.isPreviewPlaying() && this.previewAudio) {
      this.previewAudio.pause();
      this.isPreviewPlaying.set(false);
      return;
    }
    if (this.audioChunks.length === 0) return;

    this.stopPreviewAudio();
    const mimeType = this.getCleanMimeType(this.mediaRecorder?.mimeType);
    const blob = new Blob(this.audioChunks, { type: mimeType });
    this.previewUrl = URL.createObjectURL(blob);

    const audio = new Audio(this.previewUrl);
    this.previewAudio = audio;
    this.isPreviewPlaying.set(true);

    audio.onended = () => this.isPreviewPlaying.set(false);
    audio.onerror = () => this.stopPreviewAudio();
    audio.play().catch(() => this.stopPreviewAudio());
  }

  private stopPreviewAudio() {
    if (this.previewAudio) {
      this.previewAudio.pause();
      this.previewAudio = null;
    }
    if (this.previewUrl) {
      URL.revokeObjectURL(this.previewUrl);
      this.previewUrl = null;
    }
    this.isPreviewPlaying.set(false);
  }

  resumeRecording() {
    this.stopPreviewAudio();
    try {
      if (this.mediaRecorder?.state === 'paused') {
        this.mediaRecorder.resume();
      }
    } catch {
      // Ignoré si resume() non supporté
    }
    this.recordingState.set('recording');
    this.startTimer();
  }

  cancelRecording() {
    this.stopTimer();
    const recorder = this.mediaRecorder;
    this.mediaRecorder = null;

    if (recorder) {
      recorder.onstop = null;
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignoré
        }
      }
      recorder.stream.getTracks().forEach((t) => t.stop());
    }

    this.releaseStream();
    this.audioChunks = [];
    this.recordingState.set('idle');
    this.recordingSeconds.set(0);
    this.activityChange.emit(null);
    this.stopWaveCapture();
    this.liveWaves.set([]);
    this.stopPreviewAudio();
  }

  sendVoiceMessage() {
    this.activityChange.emit(null);
    this.stopPreviewAudio();
    this.stopTimer();

    const recorder = this.mediaRecorder;
    if (!recorder) return;

    const duration = this.formattedDuration();
    const mimeType = this.getCleanMimeType(recorder.mimeType);
    const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';

    const finalize = () => {
      const chunks = [...this.audioChunks];
      this.audioChunks = [];
      recorder.stream.getTracks().forEach((t) => t.stop());
      this.releaseStream();
      this.mediaRecorder = null;
      this.recordingState.set('idle');
      this.recordingSeconds.set(0);
      this.stopWaveCapture();
      this.liveWaves.set([]);

      const blob = new Blob(chunks, { type: mimeType });
      if (blob.size === 0) return;

      const file = new File([blob], `vocal_${Date.now()}.${ext}`, { type: mimeType });
      this.sendVoice.emit({ file, duration });
    };

    if (recorder.state === 'inactive') {
      finalize();
      return;
    }

    recorder.onstop = finalize;
    recorder.stop();
  }

  formattedDuration(): string {
    const s = this.recordingSeconds();
    return `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}`;
  }

  private startTimer() {
    this.stopTimer();
    this.timerInterval = setInterval(() => this.recordingSeconds.update((v) => v + 1), 1000);
  }

  private stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  ngOnDestroy() {
    this.stopTyping();
    this.cancelRecording();
  }
}