import { AVATAR_MAP, DEFAULT_AVATAR_ID } from '../data/avatars';
import { AvatarId } from '../types/game';
import type { Language } from '../i18n';

const PROFILE_KEY = 'colorlink_user_profile_v1';

export interface PlayerProfileSettings {
  nickname: string;
  avatarId: AvatarId;
  onboarded: boolean;
  tutorialCompleted: boolean;
  language?: Language;
  bgmEnabled: boolean;
  bgmVolume: number;
  sfxEnabled: boolean;
  sfxVolume: number;
}

const DEFAULT_PROFILE: PlayerProfileSettings = {
  nickname: '',
  avatarId: DEFAULT_AVATAR_ID,
  onboarded: false,
  tutorialCompleted: false,
  bgmEnabled: true,
  bgmVolume: 0.45,
  sfxEnabled: true,
  sfxVolume: 0.75,
};

let memoryProfile: PlayerProfileSettings = { ...DEFAULT_PROFILE };

export function isValidAvatarId(val: unknown): val is AvatarId {
  return typeof val === 'string' && val in AVATAR_MAP;
}

function isValidLang(val: unknown): val is Language {
  return val === 'zh' || val === 'en' || val === 'ko';
}

function clamp01(n: unknown, fallback: number): number {
  const num = Number(n);
  if (Number.isNaN(num)) return fallback;
  return Math.max(0, Math.min(1, num));
}

export function loadPlayerProfile(): PlayerProfileSettings {
  if (typeof window === 'undefined') return { ...memoryProfile };
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) {
      // Migrate legacy nickname if present
      const legacyName = window.localStorage.getItem('colorlink_player_name') || '';
      if (legacyName.trim()) {
        memoryProfile = { ...DEFAULT_PROFILE, nickname: legacyName.trim().slice(0, 16) };
      }
      return { ...memoryProfile };
    }
    const parsed = JSON.parse(raw) as Partial<PlayerProfileSettings>;
    const clean: PlayerProfileSettings = {
      nickname:
        typeof parsed.nickname === 'string' ? parsed.nickname.slice(0, 16) : DEFAULT_PROFILE.nickname,
      avatarId: isValidAvatarId(parsed.avatarId) ? parsed.avatarId : DEFAULT_AVATAR_ID,
      onboarded: Boolean(parsed.onboarded),
      tutorialCompleted:
        parsed.tutorialCompleted !== undefined
          ? Boolean(parsed.tutorialCompleted)
          : Boolean(parsed.onboarded),
      language: isValidLang(parsed.language) ? parsed.language : undefined,
      bgmEnabled: parsed.bgmEnabled !== undefined ? Boolean(parsed.bgmEnabled) : true,
      bgmVolume: clamp01(parsed.bgmVolume, DEFAULT_PROFILE.bgmVolume),
      sfxEnabled: parsed.sfxEnabled !== undefined ? Boolean(parsed.sfxEnabled) : true,
      sfxVolume: clamp01(parsed.sfxVolume, DEFAULT_PROFILE.sfxVolume),
    };
    memoryProfile = clean;
    return { ...clean };
  } catch {
    return { ...memoryProfile };
  }
}

export function savePlayerProfile(next: PlayerProfileSettings): PlayerProfileSettings {
  const clean: PlayerProfileSettings = {
    nickname: next.nickname.trim().slice(0, 16),
    avatarId: isValidAvatarId(next.avatarId) ? next.avatarId : DEFAULT_AVATAR_ID,
    onboarded: Boolean(next.onboarded),
    tutorialCompleted: Boolean(next.tutorialCompleted),
    language: isValidLang(next.language) ? next.language : undefined,
    bgmEnabled: Boolean(next.bgmEnabled),
    bgmVolume: clamp01(next.bgmVolume, DEFAULT_PROFILE.bgmVolume),
    sfxEnabled: Boolean(next.sfxEnabled),
    sfxVolume: clamp01(next.sfxVolume, DEFAULT_PROFILE.sfxVolume),
  };
  memoryProfile = clean;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PROFILE_KEY, JSON.stringify(clean));
      window.localStorage.setItem('colorlink_player_name', clean.nickname);
      if (clean.language) {
        window.localStorage.setItem('colorlink_language_v1', clean.language);
      }
    } catch {
      // Ignore storage errors (e.g., iOS private mode)
    }
  }
  return { ...clean };
}
