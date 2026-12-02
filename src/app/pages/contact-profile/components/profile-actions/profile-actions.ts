import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-profile-actions',
  standalone: true,
  templateUrl: './profile-actions.html',
  styleUrl: './profile-actions.scss',
})
export class ProfileActions {
  contactName = input.required<string>();
  isFavorite = input<boolean>(false);

  createGroup = output<void>();
  toggleFavorite = output<void>();
  clearChat = output<void>();
  blockContact = output<void>();
  reportContact = output<void>();
}