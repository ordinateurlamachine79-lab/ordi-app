import { Component, input, output } from '@angular/core';
import { ChatMessage } from '../../../../core/services/firestore';

@Component({
  selector: 'app-profile-media-preview',
  standalone: true,
  templateUrl: './profile-media-preview.html',
  styleUrl: './profile-media-preview.scss',
})
export class ProfileMediaPreview {
  mediaMessages = input.required<ChatMessage[]>();
  openStorage = output<void>();
}