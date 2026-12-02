import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth';

@Component({
  selector: 'app-google-login',
  standalone: true,
  imports: [],
  templateUrl: './google-login.html',
  styleUrl: './google-login.scss',
})
export class GoogleLogin {
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  isLoading = signal(false);
  errorMessage = signal('');

  goBack() {
    this.router.navigate(['/number-login']);
  }

  async onGoogleSignIn() {
    this.errorMessage.set('');
    this.isLoading.set(true);

    const expectedNumber =
      this.route.snapshot.queryParamMap.get('ordiNumber') ||
      localStorage.getItem('ordiapp_pending_number') ||
      '';

    try {
      const { isNewUser } = await this.authService.signInWithGoogle();
      if (!isNewUser) {
        const profile = this.authService.userProfile();
        if (expectedNumber && profile?.ordiNumber && profile.ordiNumber !== expectedNumber) {
          await this.authService.logout();
          this.errorMessage.set(
            `Ce compte Google ne correspond pas au numéro ${expectedNumber}.`
          );
          return;
        }
        localStorage.removeItem('ordiapp_pending_number');
        this.router.navigate(['/discussions']);
      } else {
        localStorage.removeItem('ordiapp_pending_number');
        this.router.navigate(['/profile-setup']);
      }
    } catch (err: any) {
      this.errorMessage.set(err?.message || 'Connexion Google annulée ou échouée.');
    } finally {
      this.isLoading.set(false);
    }
  }
}