import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../core/services/auth';

@Component({
  selector: 'app-number-login',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './number-login.html',
  styleUrl: './number-login.scss',
})
export class NumberLogin implements OnInit {
  private router = inject(Router);
  private authService = inject(AuthService);

  ordiNumber = signal('');
  errorMsg = signal('');
  isLoading = signal(false);

  isValidNumber = computed(() => /^\d{3}$/.test(this.ordiNumber().trim()));

  ngOnInit() {
    if (this.authService.userProfile()) {
      this.router.navigate(['/discussions']);
    }
  }

  onNumberChange(value: string) {
    const clean = value.replace(/\D/g, '').slice(0, 3);
    this.ordiNumber.set(clean);
    this.errorMsg.set('');
  }

  goBack() {
    this.router.navigate(['/terms']);
  }

  showHelp() {
    alert('Entrez votre numéro OrdiApp à 3 chiffres (ex: 586) pour vous connecter à votre compte via Google.');
  }

  async continueToGoogleLogin() {
    const num = this.ordiNumber().trim();
    if (!/^\d{3}$/.test(num)) {
      this.errorMsg.set('Veuillez saisir un numéro exact à 3 chiffres.');
      return;
    }

    this.errorMsg.set('');
    this.isLoading.set(true);

    try {
      const exists = await this.authService.checkOrdiNumberExists(num);
      if (!exists) {
        this.errorMsg.set(`Aucun compte OrdiApp trouvé pour le numéro ${num}.`);
        return;
      }

      localStorage.setItem('ordiapp_pending_number', num);
      this.router.navigate(['/google-login'], { queryParams: { ordiNumber: num } });
    } catch {
      this.errorMsg.set('Impossible de vérifier le numéro. Vérifiez votre connexion.');
    } finally {
      this.isLoading.set(false);
    }
  }

  createNewAccount() {
    localStorage.removeItem('ordiapp_pending_number');
    this.router.navigate(['/google-login']);
  }
}