import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth';

type EditView = 'main' | 'name' | 'infos' | 'handle' | 'handle-privacy' | 'links';
type BottomSheet = 'none' | 'duration' | 'visibility' | 'handle-actions';

@Component({
  selector: 'app-edit-profil',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './edit-profil.html',
  styleUrl: './edit-profil.scss',
})
export class EditProfilComponent implements OnInit {
  private router = inject(Router);
  authService = inject(AuthService);

  view = signal<EditView>('main');
  sheet = signal<BottomSheet>('none');
  saving = signal(false);
  copied = signal(false);

  // États du formulaire
  nameInput = '';
  infoInput = '';
  infoDuration = '1 jour';
  infoVisibility = 'Mes contacts';
  handleInput = '';
  handleEditing = false;
  handlePrivacy: 'everyone' | 'key' = 'everyone';
  linksList: string[] = [];
  newLinkInput = '';

  readonly suggestions = [
    { id: 'unavailable', label: 'Indisponible, laisser un message' },
    { id: 'sleep', label: 'Je dors' },
    { id: 'work', label: 'Au travail' },
    { id: 'travel', label: 'En voyage' },
    { id: 'gym', label: 'À la salle de sport' },
  ];

  readonly durations = ['1 heure', '8 heures', '1 jour', '2 jours', '1 semaine', 'Personnalisée'];
  readonly visibilities = ['Tout le monde', 'Mes contacts', 'Mes contacts sauf...', 'Personne'];

  ngOnInit(): void {
    const p = this.authService.userProfile();
    if (!p) return;
    this.nameInput = p.username || '';
    this.infoInput = p.infoText || '';
    this.infoDuration = p.infoDuration || '1 jour';
    this.infoVisibility = p.infoVisibility || 'Mes contacts';
    this.handleInput = p.handle || '';
    this.handlePrivacy = p.handleContactPrivacy || 'everyone';
    this.linksList = p.links ? [...p.links] : [];
  }

  goBack(): void {
    if (this.sheet() !== 'none') {
      this.sheet.set('none');
      return;
    }
    if (this.view() === 'handle-privacy') {
      this.view.set('handle');
      return;
    }
    if (this.view() !== 'main') {
      this.handleEditing = false;
      this.view.set('main');
      return;
    }
    this.router.navigate(['/profil']);
  }

  async onPhotoSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.saving.set(true);
    try {
      await this.authService.updateUserProfile({}, file);
    } finally {
      this.saving.set(false);
      input.value = '';
    }
  }

  async saveName(): Promise<void> {
    const trimmed = this.nameInput.trim();
    if (!trimmed) return;
    this.saving.set(true);
    try {
      await this.authService.updateUserProfile({ username: trimmed });
      this.view.set('main');
    } finally {
      this.saving.set(false);
    }
  }

  selectSuggestion(label: string): void {
    this.infoInput = label;
  }

  async saveInfos(): Promise<void> {
    this.saving.set(true);
    try {
      await this.authService.updateUserProfile({
        infoText: this.infoInput.trim(),
        infoDuration: this.infoDuration,
        infoVisibility: this.infoVisibility,
      });
      this.view.set('main');
    } finally {
      this.saving.set(false);
    }
  }

  async saveHandle(): Promise<void> {
    const clean = this.handleInput.trim().replace(/^@/, '');
    this.saving.set(true);
    try {
      await this.authService.updateUserProfile({
        handle: clean,
        handleContactPrivacy: this.handlePrivacy,
      });
      this.handleInput = clean;
      this.handleEditing = false;
    } finally {
      this.saving.set(false);
    }
  }

  async deleteHandle(): Promise<void> {
    this.sheet.set('none');
    this.saving.set(true);
    try {
      await this.authService.updateUserProfile({ handle: '' });
      this.handleInput = '';
    } finally {
      this.saving.set(false);
    }
  }

  async saveHandlePrivacy(value: 'everyone' | 'key'): Promise<void> {
    this.handlePrivacy = value;
    await this.authService.updateUserProfile({ handleContactPrivacy: value });
  }

  async addLink(): Promise<void> {
    const url = this.newLinkInput.trim();
    if (!url) return;
    this.linksList = [...this.linksList, url];
    this.newLinkInput = '';
    await this.authService.updateUserProfile({ links: this.linksList });
  }

  async removeLink(index: number): Promise<void> {
    this.linksList = this.linksList.filter((_, i) => i !== index);
    await this.authService.updateUserProfile({ links: this.linksList });
  }

  copyOrdiNumber(): void {
    const num = this.authService.userProfile()?.ordiNumber;
    if (!num) return;
    navigator.clipboard.writeText(num);
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 1800);
  }
}