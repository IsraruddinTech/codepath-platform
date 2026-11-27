import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKSHOP_ENGINES,
  WORKSHOP_ENGINE_LIST,
  INVENTION_SEALS,
  EMPTY_NOTEBOOK_NOTES,
  countUnlockedSeals,
  getRaraWorkshopMessage,
  mapRaraStateToMascotMood,
  mergeLegacyNotebookNotes,
  parseNotebookNotes,
  parseUnlockedSeals,
  recordWorkshopSeals,
  resolveChamberVisualState,
  resolveWorkshopEngineFromSearch,
} from './workshop-state';

test('workshop engine catalog keeps all 3 languages with Knowledge Kingdom links', () => {
  assert.equal(WORKSHOP_ENGINE_LIST.length, 3);
  assert.equal(WORKSHOP_ENGINES.python.deskName, 'Meja Logika Python');
  assert.equal(WORKSHOP_ENGINES['html-css'].deskName, 'Meja Rancang Web');
  assert.equal(WORKSHOP_ENGINES.javascript.deskName, 'Meja Mekanik Interaktif');
  assert.match(WORKSHOP_ENGINES.python.kingdomLink, /Logic Forest/);
  assert.match(WORKSHOP_ENGINES['html-css'].kingdomLink, /Structure Kingdom/);
  assert.match(WORKSHOP_ENGINES.javascript.kingdomLink, /Ember Valley/);
});

test('invention seals start empty when storage is missing or corrupted', () => {
  assert.deepEqual(parseUnlockedSeals(null), {});
  assert.deepEqual(parseUnlockedSeals('not-json'), {});
  assert.deepEqual(parseUnlockedSeals('[]'), {});
  assert.equal(countUnlockedSeals({}), 0);
});

test('recordWorkshopSeals unlocks earned seals accurately without duplicates', () => {
  const ts = '2026-11-26T12:00:00.000Z';

  const pyErr = recordWorkshopSeals({
    currentSeals: {},
    engine: 'python',
    outcome: 'error',
    timestamp: ts,
  });
  assert.equal(Boolean(pyErr.nextSeals['first-run']), true);
  assert.equal(Boolean(pyErr.nextSeals['first-python-experiment']), true);
  assert.equal(Boolean(pyErr.nextSeals['first-success']), false);
  assert.equal(countUnlockedSeals(pyErr.nextSeals), 2);

  const jsOk = recordWorkshopSeals({
    currentSeals: pyErr.nextSeals,
    engine: 'javascript',
    outcome: 'success',
    timestamp: ts,
  });
  assert.deepEqual(jsOk.newlyUnlocked.sort(), ['first-js-experiment', 'first-success']);
  assert.equal(countUnlockedSeals(jsOk.nextSeals), 4);

  const htmlPreview = recordWorkshopSeals({
    currentSeals: jsOk.nextSeals,
    engine: 'html-css',
    outcome: 'preview',
    timestamp: ts,
  });
  assert.deepEqual(htmlPreview.newlyUnlocked, ['first-html-preview']);
  assert.equal(countUnlockedSeals(htmlPreview.nextSeals), INVENTION_SEALS.length);
});

test('notebook parser and legacy migration preserve user notes safely', () => {
  assert.deepEqual(parseNotebookNotes(null), EMPTY_NOTEBOOK_NOTES);
  assert.deepEqual(parseNotebookNotes('{bad'), EMPTY_NOTEBOOK_NOTES);

  const merged = mergeLegacyNotebookNotes(
    JSON.stringify({ python: 'Catatan baru Python' }),
    JSON.stringify({ python: 'Catatan lama', javascript: 'Catatan JS lama' })
  );
  assert.equal(merged.python, 'Catatan baru Python');
  assert.equal(merged.javascript, 'Catatan JS lama');
  assert.equal(merged['html-css'], '');
});

test('Rara workshop messages, mood mapping, and testing chamber states align', () => {
  assert.equal(mapRaraStateToMascotMood('idle'), 'idle');
  assert.equal(mapRaraStateToMascotMood('typing'), 'coding');
  assert.equal(mapRaraStateToMascotMood('running'), 'thinking');
  assert.equal(mapRaraStateToMascotMood('success'), 'happy');
  assert.equal(mapRaraStateToMascotMood('error'), 'thinking');
  assert.equal(mapRaraStateToMascotMood('reset'), 'idle');

  assert.match(getRaraWorkshopMessage('idle'), /Mau bikin sesuatu/);
  assert.match(getRaraWorkshopMessage('typing'), /serius/);
  assert.match(getRaraWorkshopMessage('running'), /hasilnya/);
  assert.match(getRaraWorkshopMessage('success'), /Wah, berhasil!/);
  assert.match(getRaraWorkshopMessage('error'), /periksa lagi/);
  assert.match(getRaraWorkshopMessage('reset'), /mencoba lagi/);
  assert.match(
    getRaraWorkshopMessage('example-loaded', { exampleTitle: 'Kartu Profil' }),
    /Kartu Profil/
  );

  assert.equal(resolveChamberVisualState('IDLE'), 'standby');
  assert.equal(resolveChamberVisualState('RUNNING'), 'running');
  assert.equal(resolveChamberVisualState('SUCCESS'), 'success');
  assert.equal(resolveChamberVisualState('ERROR'), 'error');
  assert.equal(resolveChamberVisualState('TIMEOUT'), 'error');
});

test('resolveWorkshopEngineFromSearch resolves engine query params cleanly', () => {
  assert.equal(resolveWorkshopEngineFromSearch('?view=playground'), 'python');
  assert.equal(resolveWorkshopEngineFromSearch('?view=playground&engine=html-css'), 'html-css');
  assert.equal(resolveWorkshopEngineFromSearch('?engine=css'), 'html-css');
  assert.equal(resolveWorkshopEngineFromSearch('?engine=js'), 'javascript');
  assert.equal(resolveWorkshopEngineFromSearch('?engine=javascript'), 'javascript');
  assert.equal(resolveWorkshopEngineFromSearch('?engine=unknown'), 'python');
});
