import { Component, effect, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AuthService } from './core/services/auth';
import { CallService } from './core/services/call';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private authService = inject(AuthService);
  private router = inject(Router);
  callService = inject(CallService);

  constructor() {
    effect(() => {
      const uid = this.authService.userProfile()?.uid;
      if (uid) this.callService.listenForIncomingCalls(uid);
    });
  }

  acceptIncomingCall() {
    const call = this.callService.incomingCall();
    if (!call) return;
    this.router.navigate(['/call', call.chatId], {
      queryParams: { type: call.type, name: call.callerName, callId: call.callId },
    });
  }

  rejectIncomingCall() {
    const call = this.callService.incomingCall();
    if (call) this.callService.rejectCall(call.callId);
  }
}