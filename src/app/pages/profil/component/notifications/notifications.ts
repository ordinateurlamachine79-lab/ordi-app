import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-notifications',
  standalone: true,
  templateUrl: './notifications.html',
  styleUrl: './notifications.scss',
})
export class Notifications {
  private router = inject(Router);

  messageSounds = signal(true);
  reminders = signal(true);
  highPriorityNotif = signal(true);
  reactionNotif = signal(true);

  goBack(): void {
    this.router.navigate(['/profil']);
  }
}