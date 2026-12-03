import { Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { collection, getDocs } from 'firebase/firestore';
import { firestoreDb } from '../../../../core/firebase.config';
import { RichMessagePayload } from '../../../../core/services/firestore';

interface ContactOption {
  uid: string;
  username: string;
  ordiNumber: string;
  photoUrl?: string | null;
}

@Component({
  selector: 'app-attachment-drawer',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './attachment-drawer.html',
  styleUrl: './attachment-drawer.scss',
})
export class AttachmentDrawer {
  recentMedia = input<string[]>([]);

  pickGallery = output<void>();
  pickCamera = output<void>();
  pickDocument = output<void>();
  sendRich = output<RichMessagePayload>();
  closeDrawer = output<void>();

  activePanel = signal<'grid' | 'location' | 'contact' | 'poll' | 'event' | 'ai'>('grid');

  // Localisation
  locationLabel = '';
  locating = signal(false);

  // Contacts
  contacts = signal<ContactOption[]>([]);
  loadingContacts = signal(false);

  // Sondage
  pollQuestion = '';
  pollOptions = signal<string[]>(['', '']);
  pollAllowMultiple = false;

  // Événement
  eventTitle = '';
  eventDate = '';
  eventTime = '';
  eventDescription = '';

  // Image IA gratuite (Pollinations)
  aiPrompt = '';
  aiPreviewUrl = signal<string | null>(null);
  aiLoading = signal(false);

  backToGrid(): void {
    this.activePanel.set('grid');
  }

  async openContacts(): Promise<void> {
    this.activePanel.set('contact');
    if (this.contacts().length > 0) return;
    this.loadingContacts.set(true);
    try {
      const snap = await getDocs(collection(firestoreDb, 'users'));
      const list: ContactOption[] = snap.docs.map((d) => ({
        uid: d.id,
        username: d.data()['username'] || 'Utilisateur',
        ordiNumber: d.data()['ordiNumber'] || '---',
        photoUrl: d.data()['photoUrl'] || null,
      }));
      this.contacts.set(list);
    } finally {
      this.loadingContacts.set(false);
    }
  }

  sendCurrentLocation(): void {
    if (!navigator.geolocation) {
      alert('Géolocalisation non prise en charge sur cet appareil.');
      return;
    }
    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.locating.set(false);
        this.sendRich.emit({
          type: 'location',
          location: {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            label: this.locationLabel.trim() || 'Ma position actuelle',
          },
        });
        this.closeDrawer.emit();
      },
      () => {
        this.locating.set(false);
        alert('Accès GPS refusé. Vous pouvez saisir un lieu manuellement ci-dessous.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  sendManualLocation(): void {
    const label = this.locationLabel.trim();
    if (!label) return;
    this.sendRich.emit({
      type: 'location',
      location: { lat: 0, lng: 0, label },
    });
    this.locationLabel = '';
    this.closeDrawer.emit();
  }

  sendContact(contact: ContactOption): void {
    this.sendRich.emit({
      type: 'contact',
      contact: {
        name: contact.username,
        ordiNumber: contact.ordiNumber,
        photoUrl: contact.photoUrl || null,
      },
    });
    this.closeDrawer.emit();
  }

  updatePollOption(index: number, value: string): void {
    this.pollOptions.update((opts) => opts.map((o, i) => (i === index ? value : o)));
  }

  addPollOption(): void {
    if (this.pollOptions().length >= 6) return;
    this.pollOptions.update((opts) => [...opts, '']);
  }

  submitPoll(): void {
    const question = this.pollQuestion.trim();
    const cleaned = this.pollOptions()
      .map((o) => o.trim())
      .filter((o) => o.length > 0);
    if (!question || cleaned.length < 2) {
      alert('Entrez une question et au moins 2 options.');
      return;
    }
    this.sendRich.emit({
      type: 'poll',
      poll: {
        question,
        allowMultiple: this.pollAllowMultiple,
        options: cleaned.map((text, idx) => ({
          id: `opt_${idx}_${Date.now()}`,
          text,
          votes: [],
        })),
      },
    });
    this.closeDrawer.emit();
  }

  submitEvent(): void {
    if (!this.eventTitle.trim() || !this.eventDate) {
      alert('Renseignez au minimum le nom et la date de l’événement.');
      return;
    }
    this.sendRich.emit({
      type: 'event',
      event: {
        title: this.eventTitle.trim(),
        date: this.eventDate,
        time: this.eventTime || '09:00',
        description: this.eventDescription.trim(),
        going: [],
      },
    });
    this.closeDrawer.emit();
  }

  generateAiImage(): void {
    const prompt = this.aiPrompt.trim();
    if (!prompt) return;
    this.aiLoading.set(true);
    const seed = Date.now();
    this.aiPreviewUrl.set(
      `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=512&height=512&nologo=true&seed=${seed}`
    );
  }

  sendAiImage(): void {
    const url = this.aiPreviewUrl();
    if (!url) return;
    this.sendRich.emit({
      type: 'image',
      mediaUrl: url,
      text: this.aiPrompt.trim(),
    });
    this.closeDrawer.emit();
  }

  resendRecentImage(url: string): void {
    this.sendRich.emit({
      type: 'image',
      mediaUrl: url,
    });
    this.closeDrawer.emit();
  }
}