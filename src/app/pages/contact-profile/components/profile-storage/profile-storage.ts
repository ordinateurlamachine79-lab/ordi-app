import { Component, computed, input, output, signal } from '@angular/core';
import { ChatMessage } from '../../../../core/services/firestore';

@Component({
  selector: 'app-profile-storage',
  standalone: true,
  templateUrl: './profile-storage.html',
  styleUrl: './profile-storage.scss',
})
export class ProfileStorage {
  contactName = input.required<string>();
  mediaMessages = input.required<ChatMessage[]>();

  back = output<void>();

  selectedMediaIds = signal<Set<string>>(new Set());
  sortBy = signal<'recent' | 'oldest' | 'largest'>('largest');
  isSortSheetOpen = signal(false);

  sortedMedia = computed(() => {
    const list = [...this.mediaMessages()];
    return this.sortBy() === 'oldest' ? list.reverse() : list;
  });

  allSelected = computed(
    () => this.mediaMessages().length > 0 && this.selectedMediaIds().size === this.mediaMessages().length
  );

  toggleSelectMedia(id: string | undefined) {
    if (!id) return;
    this.selectedMediaIds.update((set) => {
      const next = new Set(set);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  toggleSelectAll() {
    if (this.allSelected()) {
      this.selectedMediaIds.set(new Set());
    } else {
      const allIds = this.mediaMessages().map((m) => m.id!).filter(Boolean);
      this.selectedMediaIds.set(new Set(allIds));
    }
  }

  setSort(mode: 'recent' | 'oldest' | 'largest') {
    this.sortBy.set(mode);
    this.isSortSheetOpen.set(false);
  }
}