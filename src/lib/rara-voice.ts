import { useSyncExternalStore } from 'react';

export type RaraVoiceKey =
  | 'intro'
  | 'welcome_back'
  | 'almost_there'
  | 'correct'
  | 'retry'
  | 'hydration'
  | 'great_job'
  | 'shop_buy'
  | 'shop_equip'
  | 'poke';

export const RARA_VOICE_PATHS: Record<RaraVoiceKey, string> = {
  intro: '/assets/audio/rara/rara_01_intro.mp3',
  welcome_back: '/assets/audio/rara/rara_02_welcome_back.mp3',
  almost_there: '/assets/audio/rara/rara_03_almost_there.mp3',
  correct: '/assets/audio/rara/rara_04_correct.mp3',
  retry: '/assets/audio/rara/rara_05_retry.mp3',
  hydration: '/assets/audio/rara/rara_06_hydration.mp3',
  great_job: '/assets/audio/rara/rara_07_great_job.mp3',
  shop_buy: '/assets/audio/rara/rara_08_shop_buy.mp3',
  shop_equip: '/assets/audio/rara/rara_09_shop_equip.mp3',
  poke: '/assets/audio/rara/rara_10_poke.mp3',
};

export const RARA_VOICE_STORAGE_KEY = 'codepath_rara_voice_enabled';
export const RARA_VOICE_DEFAULT_VOLUME = 0.85;
export const RARA_VOICE_COOLDOWN_MS = 600;

export interface RaraVoiceSnapshot {
  enabled: boolean;
  isPlaying: boolean;
  activeKey: RaraVoiceKey | null;
}

export type RaraVoiceListener = (snapshot: RaraVoiceSnapshot) => void;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface AudioElementLike {
  src: string;
  volume: number;
  currentTime: number;
  preload?: string;
  onended: ((this: unknown, ev?: unknown) => unknown) | null;
  onerror: ((this: unknown, ev?: unknown) => unknown) | null;
  pause(): void;
  play(): Promise<void> | void;
}

export interface DocumentVisibilityLike {
  hidden: boolean;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface RaraVoiceControllerOptions {
  storage?: StorageLike | null;
  createAudio?: () => AudioElementLike | null;
  doc?: DocumentVisibilityLike | null;
  now?: () => number;
  cooldownMs?: number;
  defaultVolume?: number;
}

export interface RaraVoiceController {
  play(key: RaraVoiceKey): boolean;
  stop(): void;
  isEnabled(): boolean;
  setEnabled(next: boolean): void;
  toggle(): boolean;
  getSnapshot(): RaraVoiceSnapshot;
  subscribe(listener: RaraVoiceListener): () => void;
  dispose(): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in private/restricted browser contexts
  }
  return null;
}

function getDefaultDocument(): DocumentVisibilityLike | null {
  if (typeof document !== 'undefined') {
    return document;
  }
  return null;
}

function createDefaultAudio(): AudioElementLike | null {
  if (typeof Audio === 'undefined') {
    return null;
  }
  try {
    const audio = new Audio();
    audio.preload = 'none';
    audio.volume = RARA_VOICE_DEFAULT_VOLUME;
    return audio as unknown as AudioElementLike;
  } catch {
    return null;
  }
}

function readStoredEnabled(storage: StorageLike | null): boolean {
  if (!storage) return true;
  try {
    const raw = storage.getItem(RARA_VOICE_STORAGE_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

function writeStoredEnabled(storage: StorageLike | null, enabled: boolean): void {
  if (!storage) return;
  try {
    storage.setItem(RARA_VOICE_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore quota or private mode storage errors
  }
}

export function createRaraVoiceController(
  options: RaraVoiceControllerOptions = {}
): RaraVoiceController {
  const resolveStorage = () =>
    options.storage !== undefined ? options.storage : getDefaultStorage();
  const resolveDocument = () =>
    options.doc !== undefined ? options.doc : getDefaultDocument();
  const createAudio = options.createAudio ?? createDefaultAudio;
  const now = options.now ?? (() => Date.now());
  const cooldownMs = options.cooldownMs ?? RARA_VOICE_COOLDOWN_MS;
  const defaultVolume = options.defaultVolume ?? RARA_VOICE_DEFAULT_VOLUME;

  let enabled = readStoredEnabled(resolveStorage());
  let isPlaying = false;
  let activeKey: RaraVoiceKey | null = null;
  let audioInstance: AudioElementLike | null = null;
  let lastPlayedKey: RaraVoiceKey | null = null;
  let lastPlayedAt = -Infinity;
  let playbackToken = 0;

  let snapshot: RaraVoiceSnapshot = {
    enabled,
    isPlaying,
    activeKey,
  };

  const listeners = new Set<RaraVoiceListener>();

  const emit = () => {
    if (
      snapshot.enabled === enabled &&
      snapshot.isPlaying === isPlaying &&
      snapshot.activeKey === activeKey
    ) {
      return;
    }
    snapshot = { enabled, isPlaying, activeKey };
    listeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch {
        // Isolate subscriber errors
      }
    });
  };

  const getAudio = (): AudioElementLike | null => {
    if (!audioInstance) {
      audioInstance = createAudio();
      if (audioInstance) {
        audioInstance.volume = defaultVolume;
      }
    }
    return audioInstance;
  };

  const stop = () => {
    playbackToken += 1;
    if (audioInstance) {
      try {
        audioInstance.pause();
        audioInstance.currentTime = 0;
      } catch {
        // Ignore media reset errors
      }
    }
    isPlaying = false;
    activeKey = null;
    emit();
  };

  const play = (key: RaraVoiceKey): boolean => {
    if (!enabled) return false;

    const src = RARA_VOICE_PATHS[key];
    if (!src) return false;

    const currentTimeMs = now();
    if (lastPlayedKey === key && currentTimeMs - lastPlayedAt < cooldownMs) {
      return false;
    }

    const audio = getAudio();
    if (!audio) return false;

    const token = ++playbackToken;
    lastPlayedKey = key;
    lastPlayedAt = currentTimeMs;

    try {
      audio.pause();
      audio.currentTime = 0;
      audio.volume = defaultVolume;
      audio.src = src;

      audio.onended = () => {
        if (playbackToken !== token) return;
        isPlaying = false;
        activeKey = null;
        emit();
      };

      audio.onerror = () => {
        if (playbackToken !== token) return;
        isPlaying = false;
        activeKey = null;
        emit();
      };

      isPlaying = true;
      activeKey = key;
      emit();

      const playResult = audio.play();
      if (playResult && typeof playResult.catch === 'function') {
        playResult.catch(() => {
          if (playbackToken !== token) return;
          isPlaying = false;
          activeKey = null;
          emit();
        });
      }
      return true;
    } catch {
      if (playbackToken === token) {
        isPlaying = false;
        activeKey = null;
        emit();
      }
      return false;
    }
  };

  const setEnabled = (next: boolean) => {
    const normalized = Boolean(next);
    enabled = normalized;
    writeStoredEnabled(resolveStorage(), normalized);
    if (!normalized) {
      stop();
      return;
    }
    emit();
  };

  const toggle = (): boolean => {
    const next = !enabled;
    setEnabled(next);
    return next;
  };

  const getSnapshot = (): RaraVoiceSnapshot => snapshot;

  const subscribe = (listener: RaraVoiceListener): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const handleVisibilityChange = () => {
    const doc = resolveDocument();
    if (doc?.hidden) {
      stop();
    }
  };

  const doc = resolveDocument();
  if (doc) {
    try {
      doc.addEventListener('visibilitychange', handleVisibilityChange);
    } catch {
      // Ignore listener errors in non-standard environments
    }
  }

  const dispose = () => {
    stop();
    if (doc) {
      try {
        doc.removeEventListener('visibilitychange', handleVisibilityChange);
      } catch {
        // Ignore cleanup errors
      }
    }
    listeners.clear();
  };

  return {
    play,
    stop,
    isEnabled: () => enabled,
    setEnabled,
    toggle,
    getSnapshot,
    subscribe,
    dispose,
  };
}

const defaultController = createRaraVoiceController();

const SERVER_SNAPSHOT: RaraVoiceSnapshot = {
  enabled: true,
  isPlaying: false,
  activeKey: null,
};

export function playRaraVoice(key: RaraVoiceKey): boolean {
  return defaultController.play(key);
}

export function stopRaraVoice(): void {
  defaultController.stop();
}

export function isRaraVoiceEnabled(): boolean {
  return defaultController.isEnabled();
}

export function setRaraVoiceEnabled(enabled: boolean): void {
  defaultController.setEnabled(enabled);
}

export function toggleRaraVoice(): boolean {
  return defaultController.toggle();
}

export function getRaraVoiceSnapshot(): RaraVoiceSnapshot {
  return defaultController.getSnapshot();
}

export function subscribeRaraVoice(listener: RaraVoiceListener): () => void {
  return defaultController.subscribe(listener);
}

export function useRaraVoice() {
  const snapshot = useSyncExternalStore(
    subscribeRaraVoice,
    getRaraVoiceSnapshot,
    () => SERVER_SNAPSHOT
  );

  return {
    enabled: snapshot.enabled,
    isPlaying: snapshot.isPlaying,
    activeKey: snapshot.activeKey,
    toggle: toggleRaraVoice,
    setEnabled: setRaraVoiceEnabled,
    play: playRaraVoice,
    stop: stopRaraVoice,
  };
}
