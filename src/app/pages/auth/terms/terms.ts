import { Component, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth';

@Component({
  selector: 'app-terms',
  standalone: true,
  templateUrl: './terms.html',
  styleUrl: './terms.scss',
})
export class Terms {
  private router = inject(Router);
  private authService = inject(AuthService);

  menuOpen = signal(false);
  selectedLanguage = signal('Français');
  private languages = ['Français', 'English'];

  constructor() {
    effect(() => {
      if (this.authService.userProfile()) {
        this.router.navigate(['/discussions']);
      }
    });
  }

  toggleMenu() {
    this.menuOpen.update((v) => !v);
  }

  cycleLanguage() {
    const idx = this.languages.indexOf(this.selectedLanguage());
    this.selectedLanguage.set(this.languages[(idx + 1) % this.languages.length]);
  }

  openHelp() {
    this.menuOpen.set(false);
    alert('OrdiApp utilise votre compte Google et un numéro unique à 3 chiffres pour échanger.');
  }

  acceptAndContinue() {
    localStorage.setItem('ordiapp_terms_accepted', 'true');
    this.router.navigate(['/number-login']);
  }
}