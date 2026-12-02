import { Component, inject, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth';

@Component({
  selector: 'app-profile-setup',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './profile-setup.html',
  styleUrl: './profile-setup.scss',
})
export class ProfileSetup implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);

  username = signal('');
  photoPreview = signal<string | null>(null);
  selectedPhotoFile: File | null = null;
  isLoading = signal(false);
  errorMessage = signal('');

  ngOnInit() {
    const user = this.authService.currentUser();
    if (!user) {
      this.router.navigate(['/google-login']);
      return;
    }
    this.username.set(user.displayName || '');
    this.photoPreview.set(user.photoURL || null);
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

  async onFinish() {
    if (!this.username().trim()) {
      this.errorMessage.set('Veuillez saisir votre nom.');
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