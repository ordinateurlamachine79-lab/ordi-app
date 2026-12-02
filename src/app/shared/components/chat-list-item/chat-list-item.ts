import { Component, computed, input, output } from '@angular/core';
import { ChatActivity, Firestore } from '../../../core/services/firestore';

export interface ChatListItemData {
  id: string;
  name: string;
  avatar: string;
  photoUrl?: string | null;
  lastMessage: string;
  lastMessageIsMine?: boolean;
  lastMessageStatus?: 'sending' | 'sent' | 'delivered' | 'read';
  time: string;
  unreadCount: number;
  activity?: ChatActivity;
  activityAuthor?: string; // utile pour les groupes (ex: "Aura")
}

@Component({
  selector: 'app-chat-list-item',
  standalone: true,
  templateUrl: './chat-list-item.html',
  styleUrl: './chat-list-item.scss',
})
export class ChatListItem {
  item = input.required<ChatListItemData>();
  selectItem = output<string>();

  activityLabel = computed(() => {
    const act = this.item().activity;
    if (!act) return '';

    const prefix = this.item().activityAuthor ? `${this.item().activityAuthor} est ` : '';
    if (act === 'typing') return `${prefix}en train d'écrire...`;
    if (act === 'recording') return `${prefix}en train d'enregistrer un audio...`;
    if (act === 'sending_media') return `${prefix}en train d'envoyer un fichier...`;
    return '';
  });
}