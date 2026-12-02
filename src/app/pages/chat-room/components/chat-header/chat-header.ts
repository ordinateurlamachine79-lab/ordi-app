import { Component, input, output, signal } from '@angular/core';

@Component({
  selector: 'app-chat-header',
  standalone: true,
  templateUrl: './chat-header.html',
  styleUrl: './chat-header.scss',
})
export class ChatHeader {
  contactName = input.required<string>();
  photoUrl = input<string | null>(null);
  subtitle = input<string>('');

  openProfile = output<void>();

  back = output<void>();
  call = output<'audio' | 'video'>();
  clearChat = output<void>();

  isMenuOpen = signal(false);

  toggleMenu() {
    this.isMenuOpen.update((v) => !v);
  }
}