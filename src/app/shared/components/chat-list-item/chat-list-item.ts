import { Component, computed, inject, input, output } from '@angular/core';
import { ChatActivity } from '../../../core/services/firestore';
import { LanguageService } from '../../../core/services/language';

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
  activityAuthor?: string;
}

@Component({
  selector: 'app-chat-list-item',
  standalone: true,
  templateUrl: './chat-list-item.html',
  styleUrl: './chat-list-item.scss',
})
export class ChatListItem {
  private lang = inject(LanguageService);

  item = input.required<ChatListItemData>();
  selectItem = output<string>();

  activityLabel = computed(() => {
    const act = this.item().activity;
    if (!act) return '';

    const author = this.item().activityAuthor;
    if (act === 'typing') {
      return author
        ? this.lang.t('activity.typingAuthor', { author })
        : this.lang.t('activity.typing');
    }
    if (act === 'recording') {
      return author
        ? this.lang.t('activity.recordingAuthor', { author })
        : this.lang.t('activity.recording');
    }
    if (act === 'sending_media') {
      return author
        ? this.lang.t('activity.sendingMediaAuthor', { author })
        : this.lang.t('activity.sendingMedia');
    }
    return '';
  });
}