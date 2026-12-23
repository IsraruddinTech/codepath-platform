import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  GATEWAY_STAGES,
  GATEWAY_STORAGE_KEY,
  GATEWAY_TIMING,
  getInitialGatewayStage,
  getStageIndex,
  isRootEntryRoute,
  isStageAtLeast,
  shouldShowGateway,
} from './gateway-logic';

test('GATEWAY_STORAGE_KEY is non-empty string', () => {
  assert.equal(typeof GATEWAY_STORAGE_KEY, 'string');
  assert.ok(GATEWAY_STORAGE_KEY.length > 0);
});

test('GATEWAY_STAGES follows exact sequential cinematic order', () => {
  assert.deepEqual(GATEWAY_STAGES, [
    'KINGDOM_REVEAL',
    'CAMERA_APPROACH',
    'GATE_OPEN',
    'RARA_APPEARS',
    'WELCOME_MESSAGE',
    'ENTER_CODEPATH',
    'EXISTING_HOMEPAGE',
  ]);
});

test('GATEWAY_TIMING stages are strictly sequential without simultaneous overlap', () => {
  assert.equal(GATEWAY_TIMING.kingdomRevealStart, 0);
  assert.equal(
    GATEWAY_TIMING.cameraApproachStart,
    GATEWAY_TIMING.kingdomRevealStart + GATEWAY_TIMING.kingdomRevealDuration
  );
  assert.equal(
    GATEWAY_TIMING.gateOpenStart,
    GATEWAY_TIMING.cameraApproachStart + GATEWAY_TIMING.cameraApproachDuration
  );
  assert.equal(
    GATEWAY_TIMING.raraAppearStart,
    GATEWAY_TIMING.gateOpenStart + GATEWAY_TIMING.gateOpenDuration
  );
  assert.equal(
    GATEWAY_TIMING.welcomeMessageStart,
    GATEWAY_TIMING.raraAppearStart + GATEWAY_TIMING.raraAppearDuration
  );
  assert.equal(
    GATEWAY_TIMING.enterCodepathStart,
    GATEWAY_TIMING.welcomeMessageStart + GATEWAY_TIMING.welcomeMessageDuration
  );
});

test('isRootEntryRoute matches root and landing routes only', () => {
  assert.equal(isRootEntryRoute('/', ''), true);
  assert.equal(isRootEntryRoute('', ''), true);
  assert.equal(isRootEntryRoute('/', '?view=landing'), true);
  assert.equal(isRootEntryRoute('/', '?utm_source=demo'), true);
});

test('isRootEntryRoute rejects direct internal URLs and auth paths', () => {
  assert.equal(isRootEntryRoute('/', '?view=playground'), false);
  assert.equal(isRootEntryRoute('/', '?view=learning-paths'), false);
  assert.equal(isRootEntryRoute('/', '?view=dashboard'), false);
  assert.equal(isRootEntryRoute('/', '?view=admin'), false);
  assert.equal(isRootEntryRoute('/', '?view=profile'), false);
  assert.equal(isRootEntryRoute('/', '?view=companion'), false);
  assert.equal(isRootEntryRoute('/', '?lesson=les-1-1'), false);
  assert.equal(isRootEntryRoute('/', '?module=mod-1'), false);
  assert.equal(isRootEntryRoute('/', '?quiz=mod-1'), false);
  assert.equal(isRootEntryRoute('/', '?path=python-untuk-pemula'), false);
  assert.equal(isRootEntryRoute('/', '?token=abc123'), false);
  assert.equal(isRootEntryRoute('/login', ''), false);
  assert.equal(isRootEntryRoute('/register', ''), false);
  assert.equal(isRootEntryRoute('/reset-password/xyz', ''), false);
  assert.equal(isRootEntryRoute('/accept-invite/xyz', ''), false);
});

test('shouldShowGateway shows on fresh root visit and hides once stored in sessionStorage', () => {
  assert.equal(
    shouldShowGateway({
      pathname: '/',
      search: '',
      storedValue: null,
    }),
    true
  );

  assert.equal(
    shouldShowGateway({
      pathname: '/',
      search: '',
      storedValue: '1',
    }),
    false
  );

  assert.equal(
    shouldShowGateway({
      pathname: '/',
      search: '',
      storedValue: 'true',
    }),
    false
  );
});

test('shouldShowGateway never blocks internal routes even on fresh session', () => {
  assert.equal(
    shouldShowGateway({
      pathname: '/',
      search: '?view=playground',
      storedValue: null,
    }),
    false
  );
  assert.equal(
    shouldShowGateway({
      pathname: '/',
      search: '?lesson=les-1-1',
      storedValue: null,
    }),
    false
  );
  assert.equal(
    shouldShowGateway({
      pathname: '/login',
      search: '',
      storedValue: null,
    }),
    false
  );
});

test('shouldShowGateway supports autostart skip and explicit intro replay override', () => {
  assert.equal(
    shouldShowGateway({
      pathname: '/',
      search: '?autostart=1',
      storedValue: null,
    }),
    false
  );
  assert.equal(
    shouldShowGateway({
      pathname: '/',
      search: '?intro=1',
      storedValue: '1',
    }),
    true
  );
  assert.equal(
    shouldShowGateway({
      pathname: '/',
      search: '',
      storedValue: '1',
      forcePlay: true,
    }),
    true
  );
});

test('getInitialGatewayStage respects prefers-reduced-motion with immediate calm welcome', () => {
  assert.equal(getInitialGatewayStage(false), 'KINGDOM_REVEAL');
  assert.equal(getInitialGatewayStage(true), 'ENTER_CODEPATH');
});

test('isStageAtLeast compares stage progression accurately', () => {
  assert.equal(getStageIndex('KINGDOM_REVEAL'), 0);
  assert.equal(isStageAtLeast('KINGDOM_REVEAL', 'GATE_OPEN'), false);
  assert.equal(isStageAtLeast('GATE_OPEN', 'GATE_OPEN'), true);
  assert.equal(isStageAtLeast('WELCOME_MESSAGE', 'RARA_APPEARS'), true);
  assert.equal(isStageAtLeast('ENTER_CODEPATH', 'WELCOME_MESSAGE'), true);
});

test('RarasAdventureGateway removes Lewati Intro completely and preserves Masuk ke CodePath as sole action button', () => {
  const gatewaySource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/gateway/RarasAdventureGateway.tsx'),
    'utf8'
  );

  assert.equal(gatewaySource.includes('Lewati Intro'), false);
  assert.equal(gatewaySource.includes('gateway-skip-top'), false);
  assert.equal(gatewaySource.includes('gateway-skip-secondary'), false);
  assert.equal(gatewaySource.includes('handleSkipIntro'), false);

  assert.equal(gatewaySource.includes('data-testid="gateway-enter-btn"'), true);
  assert.equal(gatewaySource.includes('Masuk ke CodePath'), true);
  assert.equal(gatewaySource.includes('Hai! Akhirnya kamu datang. Yuk, masuk!'), true);
  assert.equal(gatewaySource.includes('Tempat belajar coding dari dasar bareng Rara.'), true);
});
