import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { doc, onSnapshot, Unsubscribe } from 'firebase/firestore';
import { firestoreDb } from '../../core/firebase.config';
import { AuthService } from '../../core/services/auth';
import { CallService } from '../../core/services/call';
import { LanguageService } from '../../core/services/language';

@Component({
  selector: 'app-call-screen',
  standalone: true,
  imports: [],
  templateUrl: './call-screen.html',
  styleUrl: './call-screen.scss',
})
export class CallScreen implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authService = inject(AuthService);
  callService = inject(CallService);
  lang = inject(LanguageService);

  localVideo = viewChild<ElementRef<HTMLVideoElement>>('localVideo');
  remoteVideo = viewChild<ElementRef<HTMLVideoElement>>('remoteVideo');
  remoteAudio = viewChild<ElementRef<HTMLAudioElement>>('remoteAudio');

  chatId = signal(this.route.snapshot.paramMap.get('id') || 'contact');
  contactName = signal(this.route.snapshot.queryParamMap.get('name') || 'Contact');
  contactPhoto = signal<string | null>(null);
  isCalleeOnline = signal(false);

  callType = signal<'audio' | 'video'>(
    (this.route.snapshot.queryParamMap.get('type') as 'audio' | 'video') || 'audio'
  );
  incomingCallId = signal<string | null>(this.route.snapshot.queryParamMap.get('callId'));

  isSpeakerOn = signal(true);
  isMoreOpen = signal(false);
  callSeconds = signal(0);

  private timer: ReturnType<typeof setInterval> | null = null;
  private userUnsub: Unsubscribe | null = null;

  constructor() {
    effect(() => {
      const local = this.callService.localStream();
      const el = this.localVideo()?.nativeElement;
      if (el && local) el.srcObject = local;
    });

    effect(() => {
      const remote = this.callService.remoteStream();
      const vid = this.remoteVideo()?.nativeElement;
      const aud = this.remoteAudio()?.nativeElement;
      if (vid && remote) vid.srcObject = remote;
      if (aud && remote) aud.srcObject = remote;
    });

    effect(() => {
      const state = this.callService.callState();
      if (state === 'connected') {
        if (!this.timer) {
          this.timer = setInterval(() => this.callSeconds.update((s) => s + 1), 1000);
        }
      } else if (state === 'ended') {
        this.stopTimer();
        this.router.navigate(['/appels']);
      }
    });
  }

  async ngOnInit(): Promise<void> {
    const user = this.authService.userProfile();
    if (!user) return;

    const calleeUid = this.chatId().split('_').find((uid) => uid !== user.uid) || '';
    if (calleeUid) {
      this.listenToCalleeStatus(calleeUid);
    }

    try {
      const answerId = this.incomingCallId();
      if (answerId) {
        await this.callService.answerCall(answerId, this.callType());
      } else {
        if (!calleeUid) return;
        await this.callService.startCall({
          chatId: this.chatId(),
          callerUid: user.uid,
          callerName: user.username,
          calleeUid,
          calleeName: this.contactName(),
          type: this.callType(),
        });
      }
    } catch (err) {
      console.error('Erreur démarrage appel:', err);
      alert(this.lang.t('call.micError'));
      this.router.navigate(['/appels']);
    }
  }

  private listenToCalleeStatus(calleeUid: string): void {
    this.userUnsub = onSnapshot(doc(firestoreDb, 'users', calleeUid), (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      if (data['username']) this.contactName.set(data['username']);
      this.contactPhoto.set(data['photoUrl'] || null);
      this.isCalleeOnline.set(!!data['isOnline']);
    });
  }

  formattedTime(): string {
    const s = this.callSeconds();
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  statusLabel(): string {
    const state = this.callService.callState();
    if (state === 'connected') return this.formattedTime();
    if (state === 'calling') {
      return this.isCalleeOnline() ? this.lang.t('call.calling') : this.lang.t('call.connecting');
    }
    return this.lang.t('call.connecting');
  }

  toggleMute() {
    this.callService.toggleMute();
  }

  toggleVideoMode() {
    if (this.callType() === 'video') {
      this.callService.toggleCamera();
    } else {
      this.callType.set('video');
    }
  }

  toggleSpeaker() {
    this.isSpeakerOn.update((v) => !v);
    const aud = this.remoteAudio()?.nativeElement;
    if (aud) aud.muted = !this.isSpeakerOn();
  }

  openChat() {
    this.isMoreOpen.set(false);
    this.router.navigate(['/chat', this.chatId()]);
  }

  async endCall() {
    await this.callService.endCall();
    this.router.navigate(['/appels']);
  }

  private stopTimer() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  ngOnDestroy() {
    this.stopTimer();
    this.userUnsub?.();
    if (this.callService.callState() !== 'ended') {
      this.callService.endCall();
    }
  }
}