import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AppLang, LanguageService } from '../../../../core/services/language';

@Component({
  selector: 'app-langue',
  standalone: true,
  templateUrl: './langue.html',
  styleUrl: './langue.scss',
})
export class Langue {
  private router = inject(Router);
  lang = inject(LanguageService);

  languages: { code: AppLang; native: string; subKey: 'lang.frSub' | 'lang.enSub' }[] = [
    { code: 'fr', native: 'Français', subKey: 'lang.frSub' },
    { code: 'en', native: 'English', subKey: 'lang.enSub' },
  ];

  selectLanguage(code: AppLang): void {
    this.lang.setLanguage(code);
  }

  goBack(): void {
    this.router.navigate(['/profil']);
  }
}