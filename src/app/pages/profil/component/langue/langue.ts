import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-langue',
  standalone: true,
  templateUrl: './langue.html',
  styleUrl: './langue.scss',
})
export class Langue {
  private router = inject(Router);
  selectedLanguage = signal('fr');

  languages = [
    { code: 'fr', native: 'Français', sub: "langue de l'appareil" },
    { code: 'en', native: 'English', sub: 'Anglais' },
    { code: 'ha', native: 'Hausa', sub: 'Haoussa' },
    { code: 'ar', native: 'العربية', sub: 'Arabe' },
    { code: 'es', native: 'Español', sub: 'Espagnol' },
    { code: 'de', native: 'Deutsch', sub: 'Allemand' },
    { code: 'pt', native: 'Português', sub: 'Portugais' },
    { code: 'zh', native: '简体中文', sub: 'Chinois simplifié' },
  ];

  goBack(): void {
    this.router.navigate(['/profil']);
  }
}