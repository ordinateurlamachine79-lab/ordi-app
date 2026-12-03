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
  private audioChunks: Blob[] = [];

  private startWaveCapture(stream: MediaStream) {
    this.stopWaveCapture();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.audioCtx = new AudioCtx();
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
    this.activityChange.emit('recording');
    this.activeDrawer.set('none');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.audioChunks = [];

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t));
      this.mediaRecorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) this.audioChunks.push(e.data);
      };
      this.mediaRecorder.start(250);
      this.recordingState.set('recording');
      this.recordingSeconds.set(0);
      this.liveWaves.set([]);
      this.startWaveCapture(stream);
      this.startTimer();
    } catch {
      alert('Impossible d’accéder au microphone.');
    }
  }

  pauseRecording() {
    if (this.mediaRecorder?.state === 'recording') this.mediaRecorder.pause();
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
    const mimeType = this.mediaRecorder?.mimeType || 'audio/webm';
    const blob = new Blob(this.audioChunks, { type: mimeType });
    this.previewUrl = URL.createObjectURL(blob);

    const audio = new Audio(this.previewUrl);
    this.previewAudio = audio;
    this.isPreviewPlaying.set(true);

    audio.onended = () => {
      this.isPreviewPlaying.set(false);
    };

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
    if (this.mediaRecorder?.state === 'paused') this.mediaRecorder.resume();
    this.recordingState.set('recording');
    this.startTimer();
  }

  cancelRecording() {
    this.stopTimer();
    this.mediaRecorder?.stream.getTracks().forEach((t) => t.stop());
    this.mediaRecorder = null;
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
    if (!this.mediaRecorder) return;
    const duration = this.formattedDuration();
    const mimeType = this.mediaRecorder.mimeType || 'audio/webm';
    const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
    this.stopTimer();

    this.mediaRecorder.onstop = () => {
      const blob = new Blob(this.audioChunks, { type: mimeType });
      const file = new File([blob], `vocal_${Date.now()}.${ext}`, { type: mimeType });
      this.mediaRecorder?.stream.getTracks().forEach((t) => t.stop());
      this.mediaRecorder = null;
      this.recordingState.set('idle');
      this.recordingSeconds.set(0);
      this.sendVoice.emit({ file, duration });
      this.stopWaveCapture();
      this.liveWaves.set([]);
    };

    this.mediaRecorder.stop();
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