import { Component, inject, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth';

type AuthStep = 'splash' | 'terms' | 'google' | 'profile';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './auth.html',
  styleUrl: './auth.scss',
})
export class Auth implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);

  step = signal<AuthStep>('splash');
  isLoading = signal(false);
  errorMessage = signal('');

  username = signal('');
  photoPreview = signal<string | null>(null);
  selectedPhotoFile: File | null = null;

  ngOnInit() {
    // Écran de démarrage (1,8 seconde) puis passage aux conditions
    setTimeout(() => {
      if (this.authService.userProfile()) {
        this.router.navigate(['/discussions']);
      } else {
        this.step.set('terms');
      }
    }, 1800);
  }

  acceptTerms() {
    this.step.set('google');
  }

  async onGoogleSignIn() {
    this.errorMessage.set('');
    this.isLoading.set(true);

    try {
      const { user, isNewUser } = await this.authService.signInWithGoogle();
      if (!isNewUser) {
        this.router.navigate(['/discussions']);
      } else {
        this.username.set(user.displayName || '');
        this.photoPreview.set(user.photoURL || null);
        this.step.set('profile');
      }
    } catch (err: any) {
      this.errorMessage.set(err?.message || 'Connexion Google annulée ou échouée.');
    } finally {
      this.isLoading.set(false);
    }
  }

  onPhotoSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.selectedPhotoFile = file;
    const reader = new FileReader();
    reader.onload = () => this.photoPreview.set(reader.result as string);
    reader.readAsDataURL(file);
  }

  async onFinishProfile() {
    if (!this.username().trim()) {
      this.errorMessage.set('Veuillez entrer votre nom.');
      return;
    }

    this.errorMessage.set('');
    this.isLoading.set(true);

    try {
      await this.authService.completeProfile(this.username().trim(), this.selectedPhotoFile);
      this.router.navigate(['/discussions']);
    } catch (err: any) {
      this.errorMessage.set(err?.message || 'Erreur lors de la création du profil.');
    } finally {
      this.isLoading.set(false);
    }
  }
}