import { Component, computed, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RichMessagePayload } from '../../../../core/services/firestore';

export interface StickerItem {
  id: string;
  pack: string;
  label: string;
  tags: string[];
  url: string;
  isCustom?: boolean;
}

export interface GifItem {
  id: string;
  title: string;
  tags: string[];
  url: string;
}

const makeCuppySticker = (bg: string, face: string, extra = ''): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    ${extra}
    <path d="M84 48 C104 48 104 78 84 78" fill="none" stroke="#5d4037" stroke-width="8" stroke-linecap="round"/>
    <path d="M24 40 H86 V74 C86 92 72 104 55 104 C38 104 24 92 24 74 Z" fill="${bg}" stroke="#4e342e" stroke-width="4"/>
    <ellipse cx="55" cy="40" rx="31" ry="10" fill="#6d4c41" stroke="#4e342e" stroke-width="4"/>
    <ellipse cx="55" cy="41" rx="22" ry="6" fill="#a1887f"/>
    ${face}
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

const makeMoodSticker = (bg: string, emoji: string, badge: string): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <circle cx="60" cy="60" r="50" fill="${bg}" stroke="#ffffff" stroke-width="5"/>
    <text x="60" y="72" text-anchor="middle" font-size="48">${emoji}</text>
    <rect x="22" y="88" width="76" height="22" rx="11" fill="#111b21"/>
    <text x="60" y="103" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-weight="700" font-size="12">${badge}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

const makeAnimatedGif = (bg1: string, bg2: string, emoji: string, caption: string): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 140">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="220" height="140" rx="14" fill="url(#g)"/>
    <g>
      <text x="110" y="76" text-anchor="middle" font-size="52">${emoji}</text>
      <animateTransform attributeName="transform" type="scale" additive="sum"
        values="1;1.12;1" dur="0.9s" repeatCount="indefinite" origin="110 60"/>
    </g>
    <rect x="24" y="100" width="172" height="26" rx="13" fill="rgba(0,0,0,0.45)"/>
    <text x="110" y="118" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-weight="800" font-size="14">${caption}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

@Component({
  selector: 'app-media-picker',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './media-picker.html',
  styleUrl: './media-picker.scss',
})
export class MediaPicker {
  selectEmoji = output<string>();
  backspace = output<void>();
  sendMedia = output<RichMessagePayload>();

  // Optionnel : colle une clé gratuite Giphy ici pour la recherche GIF en ligne
  private readonly giphyApiKey = '';

  activeTab = signal<'emoji' | 'gif' | 'sticker'>('emoji');
  searchMode = signal(false);
  manageMode = signal(false);
  searchQuery = signal('');
  activeEmotion = signal<string>('');
  activeEmojiCat = signal<string>('smileys');
  activeStickerPack = signal<string>('all');

  selectedStickerIds = signal<string[]>([]);
  liveGifs = signal<GifItem[]>([]);
  loadingGifs = signal(false);

  recentEmojis = signal<string[]>(this.loadJson('ordi_recent_emojis', ['😂', '❤️', '🔥', '👍', '🙏', '😍']));
  recentStickerIds = signal<string[]>(this.loadJson('ordi_recent_stickers', []));
  favoriteStickerIds = signal<string[]>(this.loadJson('ordi_fav_stickers', ['cuppy_love', 'cuppy_happy']));
  customStickers = signal<StickerItem[]>(this.loadJson('ordi_custom_stickers', []));

  readonly emotionChips = [
    { key: 'salut', label: 'Salut', icon: '👋' },
    { key: 'haha', label: 'Haha', icon: '😂' },
    { key: 'amour', label: 'Amour', icon: '❤️' },
    { key: 'triste', label: 'Triste', icon: '😢' },
    { key: 'wouah', label: 'Wouah', icon: '😮' },
    { key: 'genial', label: 'Génial', icon: '🎉' },
    { key: 'colere', label: 'Grr', icon: '😡' },
    { key: 'merci', label: 'Merci', icon: '🙏' },
  ];

  readonly emojiCategories = [
    {
      id: 'smileys',
      icon: '😀',
      title: 'Emojis et personnes',
      items: [
        '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃', '😉', '😊',
        '😇', '🥰', '😍', '🤩', '😘', '😗', '😚', '😋', '😛', '😜', '🤪', '😝',
        '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨', '😐', '😑', '😶', '😏', '😒',
        '🙄', '😬', '😌', '😔', '😪', '😴', '😷', '🤒', '🤕', '🤢', '🤮', '🥵',
        '🥶', '🥴', '😵', '🤯', '🤠', '🥳', '😎', '🤓', '🧐', '😕', '😟', '🙁',
        '😮', '😯', '😲', '😳', '🥺', '😦', '😨', '😰', '😥', '😢', '😭', '😱',
        '😖', '😣', '😞', '😓', '😩', '😫', '🥱', '😤', '😡', '😠', '🤬', '😈',
        '👋', '🤚', '👌', '✌️', '🤞', '🤟', '🤘', '🤙', '👈', '👉', '👆', '👇',
        '👍', '👎', '✊', '👊', '👏', '🙌', '👐', '🤲', '🤝', '🙏', '💪', '🫶',
      ],
    },
    {
      id: 'nature',
      icon: '🐻',
      title: 'Animaux et nature',
      items: [
        '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮',
        '🐷', '🐸', '🐵', '🐔', '🐧', '🐦', '🦅', '🦋', '🐝', '🐞', '🐢', '🐍',
        '🌸', '🌺', '🌻', '🌹', '🌷', '🌿', '🍀', '🌴', '🌵', '🌞', '🌙', '⭐',
        '🌟', '⚡', '🔥', '🌈', '☁️', '🌧️', '❄️', '💧',
      ],
    },
    {
      id: 'food',
      icon: '🍔',
      title: 'Nourriture et boissons',
      items: [
        '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🥭', '🍍', '🥥', '🥑',
        '🍔', '🍟', '🍕', '🌭', '🥪', '🌮', '🌯', '🍗', '🍖', '🍝', '🍜', '🍣',
        '🍰', '🎂', '🧁', '🍩', '🍪', '🍫', '🍿', '☕', '🍵', '🧃', '🥤', '🍻',
      ],
    },
    {
      id: 'activities',
      icon: '⚽',
      title: 'Activités et célébrations',
      items: [
        '⚽', '🏀', '🏈', '⚾', '🎾', '🏐', '🎮', '🕹️', '🎲', '🎯', '🎳', '🎸',
        '🎧', '🎤', '🎬', '🎨', '🏆', '🥇', '🎉', '🎊', '🎈', '🎁', '🎂', '✨',
      ],
    },
    {
      id: 'objects',
      icon: '💡',
      title: 'Objets et symboles',
      items: [
        '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💔', '❣️', '💕', '💞',
        '💯', '💢', '💥', '💫', '💦', '💤', '✅', '❌', '❓', '❗', '🚀', '✈️',
        '🚗', '📱', '💻', '⌚', '📷', '🔔', '🔒', '🔑', '💡', '💰', '💎', '📌',
      ],
    },
  ];

  readonly builtInStickers: StickerItem[] = [
    // Pack Cuppy
    {
      id: 'cuppy_happy',
      pack: 'Cuppy',
      label: 'Content',
      tags: ['salut', 'haha', 'genial', 'content', 'cafe'],
      url: makeCuppySticker(
        '#fff8e1',
        '<circle cx="44" cy="64" r="4" fill="#3e2723"/><circle cx="66" cy="64" r="4" fill="#3e2723"/><path d="M45 75 Q55 86 65 75" fill="none" stroke="#3e2723" stroke-width="3.5" stroke-linecap="round"/>'
      ),
    },
    {
      id: 'cuppy_laugh',
      pack: 'Cuppy',
      label: 'MDR',
      tags: ['haha', 'lol', 'mdr', 'rire'],
      url: makeCuppySticker(
        '#fff3e0',
        '<path d="M38 62 L47 66 L38 70" fill="none" stroke="#3e2723" stroke-width="3.2" stroke-linecap="round"/><path d="M72 62 L63 66 L72 70" fill="none" stroke="#3e2723" stroke-width="3.2" stroke-linecap="round"/><path d="M43 75 Q55 92 67 75 Z" fill="#e53935"/>',
        '<circle cx="20" cy="64" r="5" fill="#29b6f6"/><circle cx="98" cy="60" r="5" fill="#29b6f6"/>'
      ),
    },
    {
      id: 'cuppy_love',
      pack: 'Cuppy',
      label: 'Amour',
      tags: ['amour', 'coeur', 'love', 'merci'],
      url: makeCuppySticker(
        '#fce4ec',
        '<text x="43" y="70" text-anchor="middle" font-size="16">❤️</text><text x="67" y="70" text-anchor="middle" font-size="16">❤️</text><path d="M47 78 Q55 86 63 78" fill="none" stroke="#c2185b" stroke-width="3.2" stroke-linecap="round"/>',
        '<text x="86" y="30" font-size="20">💖</text>'
      ),
    },
    {
      id: 'cuppy_sad',
      pack: 'Cuppy',
      label: 'Triste',
      tags: ['triste', 'pleure', 'desole'],
      url: makeCuppySticker(
        '#e3f2fd',
        '<circle cx="44" cy="65" r="3.8" fill="#3e2723"/><circle cx="66" cy="65" r="3.8" fill="#3e2723"/><path d="M45 83 Q55 74 65 83" fill="none" stroke="#3e2723" stroke-width="3.2" stroke-linecap="round"/><ellipse cx="44" cy="76" rx="3" ry="6" fill="#29b6f6"/>'
      ),
    },
    {
      id: 'cuppy_angry',
      pack: 'Cuppy',
      label: 'Énervé',
      tags: ['colere', 'grr', 'enerve'],
      url: makeCuppySticker(
        '#ff5252',
        '<path d="M38 58 L48 63" stroke="#3e2723" stroke-width="3.5" stroke-linecap="round"/><path d="M72 58 L62 63" stroke="#3e2723" stroke-width="3.5" stroke-linecap="round"/><circle cx="44" cy="67" r="3.5" fill="#3e2723"/><circle cx="66" cy="67" r="3.5" fill="#3e2723"/><path d="M46 82 Q55 75 64 82" fill="none" stroke="#3e2723" stroke-width="3.5" stroke-linecap="round"/>',
        '<text x="48" y="24" font-size="22">💢</text>'
      ),
    },
    {
      id: 'cuppy_wow',
      pack: 'Cuppy',
      label: 'Wouah',
      tags: ['wouah', 'surpris', 'choque'],
      url: makeCuppySticker(
        '#ede7f6',
        '<circle cx="44" cy="63" r="4.5" fill="#3e2723"/><circle cx="66" cy="63" r="4.5" fill="#3e2723"/><ellipse cx="55" cy="80" rx="7" ry="9" fill="#3e2723"/>',
        '<text x="86" y="28" font-size="20">✨</text>'
      ),
    },
    {
      id: 'cuppy_cool',
      pack: 'Cuppy',
      label: 'Cool',
      tags: ['genial', 'cool', 'salut', 'boss'],
      url: makeCuppySticker(
        '#e8f5e9',
        '<rect x="34" y="57" width="18" height="11" rx="4" fill="#111b21"/><rect x="58" y="57" width="18" height="11" rx="4" fill="#111b21"/><line x1="52" y1="62" x2="58" y2="62" stroke="#111b21" stroke-width="3"/><path d="M46 78 Q55 85 65 76" fill="none" stroke="#3e2723" stroke-width="3.2" stroke-linecap="round"/>'
      ),
    },
    {
      id: 'cuppy_question',
      pack: 'Cuppy',
      label: 'Hein ?',
      tags: ['wouah', 'hein', 'question'],
      url: makeCuppySticker(
        '#fffde7',
        '<circle cx="44" cy="65" r="3.8" fill="#3e2723"/><circle cx="66" cy="65" r="3.8" fill="#3e2723"/><line x1="46" y1="80" x2="64" y2="80" stroke="#3e2723" stroke-width="3.2" stroke-linecap="round"/>',
        '<text x="50" y="25" font-size="22" font-weight="bold" fill="#a63a3a">??</text>'
      ),
    },

    // Pack Grumpy / Humeurs
    {
      id: 'mood_salut',
      pack: 'Grumpy',
      label: 'Salut !',
      tags: ['salut', 'bonjour', 'coucou'],
      url: makeMoodSticker('#ffd54f', '👋', 'SALUT !'),
    },
    {
      id: 'mood_mdr',
      pack: 'Grumpy',
      label: 'MDR',
      tags: ['haha', 'mdr', 'lol'],
      url: makeMoodSticker('#ff8a65', '🤣', 'MDR !!'),
    },
    {
      id: 'mood_love',
      pack: 'Grumpy',
      label: 'Love',
      tags: ['amour', 'coeur', 'bisous'],
      url: makeMoodSticker('#f06292', '🥰', 'AMOUR'),
    },
    {
      id: 'mood_merci',
      pack: 'Grumpy',
      label: 'Merci',
      tags: ['merci', 'genial', 'cool'],
      url: makeMoodSticker('#4db6ac', '🙏', 'MERCI'),
    },
    {
      id: 'mood_feu',
      pack: 'Grumpy',
      label: 'Validé',
      tags: ['genial', 'feu', 'top'],
      url: makeMoodSticker('#ff7043', '🔥', 'VALIDÉ'),
    },
    {
      id: 'mood_triste',
      pack: 'Grumpy',
      label: 'Oups',
      tags: ['triste', 'pleure'],
      url: makeMoodSticker('#90caf9', '😢', 'SNIF...'),
    },
    {
      id: 'mood_wow',
      pack: 'Grumpy',
      label: 'Wouah',
      tags: ['wouah', 'incroyable'],
      url: makeMoodSticker('#ba68c8', '🤯', 'WOUAH !'),
    },
    {
      id: 'mood_ok',
      pack: 'Grumpy',
      label: 'OK Boss',
      tags: ['salut', 'genial', 'ok'],
      url: makeMoodSticker('#81c784', '😎', 'OK BOSS'),
    },
  ];

  readonly builtInGifs: GifItem[] = [
    { id: 'gif_salut', title: 'Salut', tags: ['salut', 'bonjour', 'coucou'], url: makeAnimatedGif('#ff6b6b', '#feca57', '👋', 'SALUT !') },
    { id: 'gif_haha', title: 'Haha MDR', tags: ['haha', 'mdr', 'lol', 'rire'], url: makeAnimatedGif('#ff9f43', '#ee5253', '😂', 'HAHA MDR !') },
    { id: 'gif_amour', title: 'Amour', tags: ['amour', 'coeur', 'love'], url: makeAnimatedGif('#ff6b81', '#a63a3a', '❤️', 'JE T’AIME') },
    { id: 'gif_bravo', title: 'Bravo', tags: ['genial', 'bravo', 'clap'], url: makeAnimatedGif('#1dd1a1', '#10ac84', '👏', 'BRAVO !') },
    { id: 'gif_fete', title: 'Joyeux', tags: ['genial', 'fete', 'anniversaire'], url: makeAnimatedGif('#5f27cd', '#ff9ff3', '🎉', 'GÉNIAL !') },
    { id: 'gif_wow', title: 'Wouah', tags: ['wouah', 'choque', 'surpris'], url: makeAnimatedGif('#48dbfb', '#2e86de', '😮', 'WOUAH !!') },
    { id: 'gif_triste', title: 'Triste', tags: ['triste', 'snif'], url: makeAnimatedGif('#576574', '#222f3e', '😢', 'TROP TRISTE') },
    { id: 'gif_merci', title: 'Merci', tags: ['merci', 'respect'], url: makeAnimatedGif('#00d2d3', '#01a3a4', '🙏', 'MERCI BEAUCOUP') },
    { id: 'gif_feu', title: 'Incroyable', tags: ['genial', 'feu', 'top'], url: makeAnimatedGif('#ff9f43', '#c0392b', '🔥', 'C’EST DU FEU') },
    { id: 'gif_colere', title: 'Énervé', tags: ['colere', 'grr'], url: makeAnimatedGif('#eb2f06', '#b71540', '😡', 'PAS CONTENT') },
  ];

  allStickers = computed(() => [...this.customStickers(), ...this.builtInStickers]);

  filteredGifs = computed(() => {
    const base = this.liveGifs().length > 0 ? this.liveGifs() : this.builtInGifs;
    const q = (this.searchQuery() || this.activeEmotion()).trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (g) => g.title.toLowerCase().includes(q) || g.tags.some((t) => t.includes(q))
    );
  });

  filteredStickers = computed(() => {
    let list = this.allStickers();
    const pack = this.activeStickerPack();
    const q = (this.searchQuery() || this.activeEmotion()).trim().toLowerCase();

    if (!this.searchMode()) {
      if (pack === 'recent') {
        const ids = this.recentStickerIds();
        list = ids.map((id) => list.find((s) => s.id === id)).filter((s): s is StickerItem => Boolean(s));
      } else if (pack === 'favorites') {
        const favs = new Set(this.favoriteStickerIds());
        list = list.filter((s) => favs.has(s.id));
      } else if (pack !== 'all') {
        list = list.filter((s) => s.pack === pack);
      }
    }

    if (q) {
      list = list.filter(
        (s) =>
          s.label.toLowerCase().includes(q) ||
          s.pack.toLowerCase().includes(q) ||
          s.tags.some((t) => t.includes(q))
      );
    }

    return list;
  });

  stickersByPack = computed(() => {
    const map = new Map<string, StickerItem[]>();
    for (const st of this.filteredStickers()) {
      const arr = map.get(st.pack) || [];
      arr.push(st);
      map.set(st.pack, arr);
    }
    return Array.from(map.entries()).map(([pack, items]) => ({ pack, items }));
  });

  filteredEmojiCategories = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) {
      const cat = this.activeEmojiCat();
      if (cat === 'recent') return [];
      const found = this.emojiCategories.find((c) => c.id === cat);
      return found ? [found, ...this.emojiCategories.filter((c) => c.id !== cat)] : this.emojiCategories;
    }
    return this.emojiCategories.filter((c) => c.title.toLowerCase().includes(q));
  });

  setTab(tab: 'emoji' | 'gif' | 'sticker'): void {
    this.activeTab.set(tab);
    this.manageMode.set(false);
    this.selectedStickerIds.set([]);
    if (tab === 'gif' && this.giphyApiKey && this.liveGifs().length === 0) {
      this.fetchGiphyGifs('');
    }
  }

  openSearch(): void {
    this.searchMode.set(true);
    this.manageMode.set(false);
    if (this.activeTab() === 'emoji') {
      this.activeTab.set('sticker');
    }
  }

  closeSearch(): void {
    this.searchMode.set(false);
    this.searchQuery.set('');
    this.activeEmotion.set('');
  }

  toggleManage(): void {
    this.manageMode.update((v) => !v);
    this.selectedStickerIds.set([]);
  }

  selectEmotion(key: string): void {
    const next = this.activeEmotion() === key ? '' : key;
    this.activeEmotion.set(next);
    if (this.activeTab() === 'gif' && this.giphyApiKey) {
      this.fetchGiphyGifs(next);
    }
  }

  onSearchInput(value: string): void {
    this.searchQuery.set(value);
    if (this.activeTab() === 'gif' && this.giphyApiKey) {
      this.fetchGiphyGifs(value);
    }
  }

  onPickEmoji(emoji: string): void {
    this.selectEmoji.emit(emoji);
    const updated = [emoji, ...this.recentEmojis().filter((e) => e !== emoji)].slice(0, 16);
    this.recentEmojis.set(updated);
    localStorage.setItem('ordi_recent_emojis', JSON.stringify(updated));
  }

  onPickGif(gif: GifItem): void {
    this.sendMedia.emit({
      type: 'gif',
      mediaUrl: gif.url,
    });
  }

  onStickerTap(sticker: StickerItem): void {
    if (this.manageMode()) {
      this.selectedStickerIds.update((ids) =>
        ids.includes(sticker.id) ? ids.filter((id) => id !== sticker.id) : [...ids, sticker.id]
      );
      return;
    }

    const updatedRecents = [sticker.id, ...this.recentStickerIds().filter((id) => id !== sticker.id)].slice(0, 20);
    this.recentStickerIds.set(updatedRecents);
    localStorage.setItem('ordi_recent_stickers', JSON.stringify(updatedRecents));

    this.sendMedia.emit({
      type: 'sticker',
      mediaUrl: sticker.url,
    });
  }

  favoriteSelectedStickers(): void {
    const selected = this.selectedStickerIds();
    if (selected.length === 0) return;
    const merged = Array.from(new Set([...selected, ...this.favoriteStickerIds()]));
    this.favoriteStickerIds.set(merged);
    localStorage.setItem('ordi_fav_stickers', JSON.stringify(merged));
    this.selectedStickerIds.set([]);
    this.manageMode.set(false);
  }

  deleteSelectedStickers(): void {
    const selected = new Set(this.selectedStickerIds());
    if (selected.size === 0) return;

    const nextCustom = this.customStickers().filter((s) => !selected.has(s.id));
    this.customStickers.set(nextCustom);
    localStorage.setItem('ordi_custom_stickers', JSON.stringify(nextCustom));

    const nextFavs = this.favoriteStickerIds().filter((id) => !selected.has(id));
    this.favoriteStickerIds.set(nextFavs);
    localStorage.setItem('ordi_fav_stickers', JSON.stringify(nextFavs));

    this.selectedStickerIds.set([]);
    this.manageMode.set(false);
  }

  async onCreateCustomSticker(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    try {
      const stickerUrl = await this.convertFileToStickerDataUrl(file);
      const newSticker: StickerItem = {
        id: `custom_${Date.now()}`,
        pack: 'Mes stickers',
        label: 'Mon sticker',
        tags: ['perso', 'custom'],
        url: stickerUrl,
        isCustom: true,
      };
      const updated = [newSticker, ...this.customStickers()].slice(0, 30);
      this.customStickers.set(updated);
      localStorage.setItem('ordi_custom_stickers', JSON.stringify(updated));
      this.activeStickerPack.set('all');
    } catch {
      alert('Impossible de créer le sticker depuis cette image.');
    }
  }

  private convertFileToStickerDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const size = 240;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject('Canvas indisponible');

          // Découpe carrée aux coins arrondis façon sticker
          ctx.beginPath();
          const r = 36;
          ctx.moveTo(r, 0);
          ctx.lineTo(size - r, 0);
          ctx.quadraticCurveTo(size, 0, size, r);
          ctx.lineTo(size, size - r);
          ctx.quadraticCurveTo(size, size, size - r, size);
          ctx.lineTo(r, size);
          ctx.quadraticCurveTo(0, size, 0, size - r);
          ctx.lineTo(0, r);
          ctx.quadraticCurveTo(0, 0, r, 0);
          ctx.closePath();
          ctx.clip();

          const min = Math.min(img.width, img.height);
          const sx = (img.width - min) / 2;
          const sy = (img.height - min) / 2;
          ctx.drawImage(img, sx, sy, min, min, 0, 0, size, size);

          resolve(canvas.toDataURL('image/webp', 0.8));
        };
        img.onerror = reject;
        img.src = reader.result as string;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  private async fetchGiphyGifs(term: string): Promise<void> {
    if (!this.giphyApiKey) return;
    this.loadingGifs.set(true);
    try {
      const endpoint = term.trim()
        ? `https://api.giphy.com/v1/gifs/search?api_key=${this.giphyApiKey}&q=${encodeURIComponent(term)}&limit=20&lang=fr`
        : `https://api.giphy.com/v1/gifs/trending?api_key=${this.giphyApiKey}&limit=20`;
      const res = await fetch(endpoint);
      const json = await res.json();
      const items: GifItem[] = (json.data || []).map((g: any) => ({
        id: g.id,
        title: g.title || 'GIF',
        tags: [],
        url: g.images?.fixed_width?.url || g.images?.original?.url,
      }));
      this.liveGifs.set(items.filter((i) => Boolean(i.url)));
    } catch {
      this.liveGifs.set([]);
    } finally {
      this.loadingGifs.set(false);
    }
  }

  private loadJson<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }
}