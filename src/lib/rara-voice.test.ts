import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRaraVoiceController,
  RARA_VOICE_COOLDOWN_MS,
  RARA_VOICE_DEFAULT_VOLUME,
  RARA_VOICE_PATHS,
  RARA_VOICE_STORAGE_KEY,
  type AudioElementLike,
  type DocumentVisibilityLike,
  type StorageLike,
} from './rara-voice';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function createFakeAudio(options: { rejectPlay?: boolean } = {}) {
  const state = {
    src: '',
    volume: 1,
    currentTime: 0,
    pauseCalls: 0,
    playCalls: 0,
    onended: null as ((this: unknown, ev?: unknown) => unknown) | null,
    onerror: null as ((this: unknown, ev?: unknown) => unknown) | null,
  };

  const audio: AudioElementLike = {
    get src() {
      return state.src;
    },
    set src(value: string) {
      state.src = value;
    },
    get volume() {
      return state.volume;
    },
    set volume(value: number) {
      state.volume = value;
    },
    get currentTime() {
      return state.currentTime;
    },
    set currentTime(value: number) {
      state.currentTime = value;
    },
    get onended() {
      return state.onended;
    },
    set onended(fn) {
      state.onended = fn;
    },
    get onerror() {
      return state.onerror;
    },
    set onerror(fn) {
      state.onerror = fn;
    },
    pause() {
      state.pauseCalls += 1;
    },
    play() {
      state.playCalls += 1;
      if (options.rejectPlay) {
        return Promise.reject(new Error('NotAllowedError'));
      }
      return Promise.resolve();
    },
  };

  return { audio, state };
}

function createFakeDocument() {
  const listeners = new Set<() => void>();
  let hidden = false;

  const doc: DocumentVisibilityLike = {
    get hidden() {
      return hidden;
    },
    addEventListener(type, listener) {
      if (type === 'visibilitychange') listeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === 'visibilitychange') listeners.delete(listener);
    },
  };

  return {
    doc,
    setHidden(next: boolean) {
      hidden = next;
      listeners.forEach((fn) => fn());
    },
    listenerCount: () => listeners.size,
  };
}

test('RARA_VOICE_PATHS maps all 10 mascot audio files accurately', () => {
  assert.deepEqual(RARA_VOICE_PATHS, {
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
  });
  assert.equal(Object.keys(RARA_VOICE_PATHS).length, 10);
  assert.equal(RARA_VOICE_STORAGE_KEY, 'codepath_rara_voice_enabled');
  assert.equal(RARA_VOICE_DEFAULT_VOLUME, 0.85);
  assert.equal(RARA_VOICE_COOLDOWN_MS, 600);
});

test('localStorage toggle defaults to enabled, persists changes, and stops playback when disabled', () => {
  const storage = createMemoryStorage();
  const fake = createFakeAudio();
  const controller = createRaraVoiceController({
    storage,
    createAudio: () => fake.audio,
    doc: null,
    now: () => 1000,
  });

  assert.equal(controller.isEnabled(), true);
  assert.equal(controller.getSnapshot().enabled, true);

  assert.equal(controller.play('intro'), true);
  assert.equal(fake.state.src, '/assets/audio/rara/rara_01_intro.mp3');
  assert.equal(fake.state.volume, 0.85);
  assert.equal(controller.getSnapshot().isPlaying, true);
  assert.equal(controller.getSnapshot().activeKey, 'intro');

  // Toggle off persists 'false' and stops audio immediately
  assert.equal(controller.toggle(), false);
  assert.equal(storage.getItem(RARA_VOICE_STORAGE_KEY), 'false');
  assert.equal(controller.getSnapshot().enabled, false);
  assert.equal(controller.getSnapshot().isPlaying, false);
  assert.equal(controller.getSnapshot().activeKey, null);
  assert.equal(fake.state.currentTime, 0);

  // Playback is blocked while disabled
  assert.equal(controller.play('poke'), false);
  assert.equal(fake.state.playCalls, 1);

  // New controller reads persisted 'false' from storage
  const controller2 = createRaraVoiceController({
    storage,
    createAudio: () => fake.audio,
    doc: null,
  });
  assert.equal(controller2.isEnabled(), false);

  // Toggle back on persists 'true'
  assert.equal(controller2.toggle(), true);
  assert.equal(storage.getItem(RARA_VOICE_STORAGE_KEY), 'true');

  controller.dispose();
  controller2.dispose();
});

test('throwing localStorage is handled safely without crashing', () => {
  const throwingStorage: StorageLike = {
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };
  const fake = createFakeAudio();
  const controller = createRaraVoiceController({
    storage: throwingStorage,
    createAudio: () => fake.audio,
    doc: null,
  });

  assert.equal(controller.isEnabled(), true);
  assert.equal(controller.toggle(), false);
  assert.equal(controller.toggle(), true);
  controller.dispose();
});

test('cooldown blocks repeated plays of the same key within 600ms but allows after 600ms or for a different key', () => {
  let clock = 5000;
  const fake = createFakeAudio();
  let audioCreationCount = 0;

  const controller = createRaraVoiceController({
    storage: createMemoryStorage(),
    createAudio: () => {
      audioCreationCount += 1;
      return fake.audio;
    },
    doc: null,
    now: () => clock,
  });

  assert.equal(controller.play('poke'), true);
  assert.equal(fake.state.playCalls, 1);
  assert.equal(audioCreationCount, 1);

  // Rapid repeat of same key at +300ms is blocked by 600ms cooldown
  clock += 300;
  assert.equal(controller.play('poke'), false);
  assert.equal(fake.state.playCalls, 1);

  // Different key within 600ms is allowed and reuses the singleton audio element
  clock += 100;
  fake.state.currentTime = 1.25;
  assert.equal(controller.play('correct'), true);
  assert.equal(audioCreationCount, 1);
  assert.equal(fake.state.playCalls, 2);
  assert.equal(fake.state.currentTime, 0);
  assert.equal(fake.state.src, '/assets/audio/rara/rara_04_correct.mp3');
  assert.equal(controller.getSnapshot().activeKey, 'correct');

  // Same key ('correct') allowed once 600ms has elapsed
  clock += 600;
  assert.equal(controller.play('correct'), true);
  assert.equal(fake.state.playCalls, 3);

  controller.dispose();
});

test('auto-stops on visibilitychange when tab becomes hidden and handles play/load errors silently', async () => {
  const fakeDoc = createFakeDocument();
  const fakeAudio = createFakeAudio({ rejectPlay: true });
  const events: string[] = [];

  const controller = createRaraVoiceController({
    storage: createMemoryStorage(),
    createAudio: () => fakeAudio.audio,
    doc: fakeDoc.doc,
    now: () => 2000,
  });

  const unsubscribe = controller.subscribe((snap) => {
    events.push(`${snap.enabled}:${snap.isPlaying}:${snap.activeKey ?? 'none'}`);
  });

  assert.equal(controller.play('retry'), true);
  // Wait microtask for rejected play() promise to settle silently
  await Promise.resolve();
  assert.equal(controller.getSnapshot().isPlaying, false);
  assert.equal(controller.getSnapshot().activeKey, null);
  assert.ok(events.length >= 2);

  // Now verify visibilitychange stops active playback
  const okAudio = createFakeAudio();
  const controller2 = createRaraVoiceController({
    storage: createMemoryStorage(),
    createAudio: () => okAudio.audio,
    doc: fakeDoc.doc,
    now: () => 4000,
  });

  controller2.play('welcome_back');
  assert.equal(controller2.getSnapshot().isPlaying, true);
  fakeDoc.setHidden(true);
  assert.equal(controller2.getSnapshot().isPlaying, false);
  assert.equal(controller2.getSnapshot().activeKey, null);

  // onerror also clears playing state silently
  controller2.play('shop_equip');
  assert.equal(controller2.getSnapshot().isPlaying, true);
  okAudio.state.onerror?.();
  assert.equal(controller2.getSnapshot().isPlaying, false);

  unsubscribe();
  controller.dispose();
  controller2.dispose();
  assert.equal(fakeDoc.listenerCount(), 0);
});
