import { Component, inject, input, output, signal } from '@angular/core';
import { LanguageService } from '../../../../core/services/language';


@Component({
  selector: 'app-chat-header',
  standalone: true,
  templateUrl: './chat-header.html',
  styleUrl: './chat-header.scss',
})
export class ChatHeader {

  lang = inject(LanguageService);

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