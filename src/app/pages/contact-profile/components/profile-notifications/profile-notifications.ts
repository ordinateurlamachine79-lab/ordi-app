import { Component, output, signal } from '@angular/core';

@Component({
  selector: 'app-profile-notifications',
  standalone: true,
  templateUrl: './profile-notifications.html',
  styleUrl: './profile-notifications.scss',
})
export class ProfileNotifications {
  back = output<void>();

  muteMessages = signal(false);
  muteStatus = signal(true);
}