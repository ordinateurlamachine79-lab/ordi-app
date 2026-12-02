import { Component, input, output } from '@angular/core';

export interface AppelItemData {
  id: string;
  contactName: string;
  avatar: string;
  photoUrl?: string | null;
  type: 'audio' | 'video';
  direction: 'incoming' | 'outgoing' | 'missed';
  time: string;
}

@Component({
  selector: 'app-appel-item',
  standalone: true,
  templateUrl: './appel-item.html',
  styleUrl: './appel-item.scss',
})
export class AppelItem {
  call = input.required<AppelItemData>();
  callBack = output<AppelItemData>();
}