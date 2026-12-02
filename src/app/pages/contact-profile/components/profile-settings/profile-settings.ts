import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-profile-settings',
  standalone: true,
  templateUrl: './profile-settings.html',
  styleUrl: './profile-settings.scss',
})
export class ProfileSettings {
  mediaCount = input<number>(0);
  isChatLocked = input<boolean>(false);

  openStorage = output<void>();
  openNotifications = output<void>();
  openPermissions = output<void>();
  toggleLock = output<void>();
}