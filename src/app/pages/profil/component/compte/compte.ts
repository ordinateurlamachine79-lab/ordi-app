import { Component, inject, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { getAuth, signOut } from 'firebase/auth';
import { AuthService } from '../../../../core/services/auth';

@Component({
  selector: 'app-compte',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './compte.html',
  styleUrl: './compte.scss',
})
export class Compte implements OnInit {
  private router = inject(Router);
  authService = inject(AuthService);

  securityOpen = signal(false);
  showPassword = signal(false);
  saving = signal(false);
  feedbackMsg = signal('');

  passwordInput = '';
  confirmPasswordInput = '';
  hasSavedPassword = signal(false);

  ngOnInit(): void {
    const profile = this.authService.userProfile() as Record<string, any> | null;
    if (profile?.['loginPassword']) {
      this.hasSavedPassword.set(true);
    }
  }

  goBack(): void {
    if (this.securityOpen()) {
      this.securityOpen.set(false);
      this.feedbackMsg.set('');
      return;
    }
    this.router.navigate(['/profil']);
  }

  async savePassword(): Promise<void> {
    const pwd = this.passwordInput.trim();
    const confirm = this.confirmPasswordInput.trim();

    if (pwd.length < 4) {
      this.feedbackMsg.set('Le mot de passe doit contenir au moins 4 caractères.');
      return;
    }
    if (pwd !== confirm) {
      this.feedbackMsg.set('Les deux mots de passe ne correspondent pas.');
      return;
    }

    this.saving.set(true);
    this.feedbackMsg.set('');
    try {
      await this.authService.updateUserProfile({ loginPassword: pwd } as any);
      this.hasSavedPassword.set(true);
      this.passwordInput = '';
      this.confirmPasswordInput = '';
      this.feedbackMsg.set('Mot de passe de connexion enregistré.');
    } catch {
      this.feedbackMsg.set("Erreur lors de l'enregistrement du mot de passe.");
    } finally {
      this.saving.set(false);
    }
  }

  async logout(): Promise<void> {
    try {
      await this.authService.logout();
    } catch {
      // Ignore si déjà déconnecté côté Firebase Auth
    }
    localStorage.clear();
    sessionStorage.clear();
    this.router.navigate(['/terms'], { replaceUrl: true });
  }
}