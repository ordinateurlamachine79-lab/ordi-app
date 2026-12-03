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
  password = signal('');
  showPassword = signal(false);
  passwordRequired = signal(false);
  accountUsername = signal('');
  errorMsg = signal('');
  isLoading = signal(false);

  isValidNumber = computed(() => /^\d{3}$/.test(this.ordiNumber().trim()));
  canSubmit = computed(() =>
    this.passwordRequired()
      ? this.isValidNumber() && this.password().trim().length >= 4
      : this.isValidNumber()
  );

  ngOnInit() {
    if (this.authService.userProfile()) {
      this.router.navigate(['/discussions']);
    }
  }

  onNumberChange(value: string) {
    const clean = value.replace(/\D/g, '').slice(0, 3);
    if (clean !== this.ordiNumber()) {
      this.passwordRequired.set(false);
      this.password.set('');
      this.accountUsername.set('');
    }
    this.ordiNumber.set(clean);
    this.errorMsg.set('');
  }

  onPasswordChange(value: string) {
    this.password.set(value);
    this.errorMsg.set('');
  }

  goBack() {
    if (this.passwordRequired()) {
      this.passwordRequired.set(false);
      this.password.set('');
      this.errorMsg.set('');
      return;
    }
    this.router.navigate(['/terms']);
  }

  showHelp() {
    alert(
      'Entrez votre numéro OrdiApp à 3 chiffres (ex: 586). Si vous avez activé un mot de passe dans Sécurité, il vous sera demandé avant la connexion Google.'
    );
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
      // Étape 1 : vérifier l'existence du numéro et s'il possède un mot de passe
      if (!this.passwordRequired()) {
        const status = await this.authService.checkOrdiNumberStatus(num);
        if (!status.exists) {
          this.errorMsg.set(`Aucun compte OrdiApp trouvé pour le numéro ${num}.`);
          return;
        }

        if (status.requiresPassword) {
          this.accountUsername.set(status.username || '');
          this.passwordRequired.set(true);
          return;
        }

        localStorage.setItem('ordiapp_pending_number', num);
        this.router.navigate(['/google-login'], { queryParams: { ordiNumber: num } });
        return;
      }

      // Étape 2 : vérifier le mot de passe avant l'authentification Google
      const pwd = this.password().trim();
      if (pwd.length < 4) {
        this.errorMsg.set('Veuillez saisir votre mot de passe.');
        return;
      }

      const isValid = await this.authService.verifyOrdiNumberPassword(num, pwd);
      if (!isValid) {
        this.errorMsg.set('Mot de passe incorrect. Veuillez réessayer.');
        return;
      }

      localStorage.setItem('ordiapp_pending_number', num);
      this.router.navigate(['/google-login'], { queryParams: { ordiNumber: num } });
    } catch {
      this.errorMsg.set('Impossible de vérifier le compte. Vérifiez votre connexion.');
    } finally {
      this.isLoading.set(false);
    }
  }

  createNewAccount() {
    localStorage.removeItem('ordiapp_pending_number');
    this.router.navigate(['/google-login']);
  }
}