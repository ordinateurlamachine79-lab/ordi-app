import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

type ApparenceView = 'main' | 'app-theme' | 'chat-theme';

@Component({
  selector: 'app-apparence',
  standalone: true,
  templateUrl: './apparence.html',
  styleUrl: './apparence.scss',
})
export class Apparence {
  private router = inject(Router);

  view = signal<ApparenceView>('main');
  isDarkMode = signal(false);
  selectedAccent = signal('#a63a3a');
  selectedChatTheme = signal('default');

  accentColors = [
    '#a63a3a', '#2b2b2b', '#009fe3', '#b854d4', '#e5356d', '#2463eb',
    '#0b4f7c', '#5b4bdb', '#689f38', '#00a884', '#00796b', '#3b4d3b',
    '#e6c800', '#bca382', '#946746', '#6b182c', '#e5b217', '#e56f51',
    '#e5093c', '#e64219',
  ];

  chatThemes = [
    { id: 'default', bg: '#efeae2', bubble: '#f8e8e8' },
    { id: 'ocean', bg: '#2b5876', bubble: '#e07a5f' },
    { id: 'forest', bg: '#e85d04', bubble: '#590d22' },
    { id: 'sun', bg: '#ffb703', bubble: '#caf0f8' },
    { id: 'dark', bg: '#0b141a', bubble: '#2a3942' },
    { id: 'minimal-dark', bg: '#ffffff', bubble: '#222222' },
    { id: 'minimal-purple', bg: '#ffffff', bubble: '#6c47ff' },
    { id: 'minimal-blue', bg: '#ffffff', bubble: '#2563eb' },
  ];

  goBack(): void {
    if (this.view() !== 'main') {
      this.view.set('main');
    } else {
      this.router.navigate(['/profil']);
    }
  }
}