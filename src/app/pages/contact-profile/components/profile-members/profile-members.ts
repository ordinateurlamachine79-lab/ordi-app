import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

export interface GroupMemberItem {
  uid: string;
  name: string;
  photoUrl?: string | null;
  ordiNumber?: string;
  isMe: boolean;
  isAdmin: boolean;
}

@Component({
  selector: 'app-profile-members',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './profile-members.html',
  styleUrl: './profile-members.scss',
})
export class ProfileMembers {
  members = input.required<GroupMemberItem[]>();

  addMembers = output<void>();
  memberClick = output<GroupMemberItem>();
  viewChanges = output<void>();

  isSearching = signal(false);
  searchQuery = signal('');

  filteredMembers = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const list = this.members();
    if (!q) return list;
    return list.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.ordiNumber && m.ordiNumber.toLowerCase().includes(q))
    );
  });

  toggleSearch() {
    this.isSearching.update((v) => !v);
    if (!this.isSearching()) this.searchQuery.set('');
  }
}