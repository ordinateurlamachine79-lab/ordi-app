import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-aide-commentaires',
  standalone: true,
  templateUrl: './aide-commentaires.html',
  styleUrl: './aide-commentaires.scss',
})
export class AideCommentaires {
  private router = inject(Router);
  goBack(): void {
    this.router.navigate(['/profil']);
  }
}