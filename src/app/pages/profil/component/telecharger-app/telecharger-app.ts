import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-telecharger-app',
  standalone: true,
  templateUrl: './telecharger-app.html',
  styleUrl: './telecharger-app.scss',
})
export class TelechargerApp {
  private router = inject(Router);

  // Lien actif pour Android ; Apple et Windows restent null tant qu'ils ne sont pas prêts
  readonly androidApkUrl = 'https://github.com/ordinateurlamachine79-lab/ordi-app/releases/latest/download/app-debug.apk'; readonly appleUrl: string | null = null;
  readonly windowsUrl: string | null = null;

  goBack(): void {
    this.router.navigate(['/profil']);
  }
}