import { Component, input, output, signal } from '@angular/core';

@Component({
  selector: 'app-profile-hero',
  standalone: true,
  templateUrl: './profile-hero.html',
  styleUrl: './profile-hero.scss',
})
export class ProfileHero {
  contactName = input.required<string>();
  photoUrl = input<string | null>(null);
  contactNumber = input<string>('');
  lastSeen = input<string>('En ligne récemment');

  back = output<void>();
  call = output<'audio' | 'video'>();
  search = output<void>();

  isMenuOpen = signal(false);
}