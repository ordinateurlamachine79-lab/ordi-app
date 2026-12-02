import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-discussions',
  standalone: true,
  templateUrl: './discussions.html',
  styleUrl: './discussions.scss',
})
export class Discussions {
  private router = inject(Router);

  enterToSend = signal(false);
  mediaVisibility = signal(true);
  stickerSuggestions = signal(true);
  keepArchived = signal(true);

  goBack(): void {
    this.router.navigate(['/profil']);
  }
}