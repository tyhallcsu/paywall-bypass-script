#!/usr/bin/env node
// Behavior test for per-service on/off + reorder (issue #7). The userscript is one IIFE with
// no exports, so the settings functions are lifted out of the source by name and run in a
// vm with stubbed state, storage and toast.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';

// vm arrays come from another realm, so compare through JSON.
const same = (actual, expected) => assert.equal(JSON.stringify(actual), JSON.stringify(expected));

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(ROOT, 'paywall-bypass.user.js'), 'utf8');

function lift(name) {
  const start = src.indexOf(`    function ${name}(`);
  assert.ok(start >= 0, `function ${name} missing from userscript`);
  return src.slice(start, src.indexOf('\n    }\n', start) + 7);
}

const code = `
  const STORAGE_KEYS = { serviceOrder: 'serviceOrder', disabledServices: 'disabledServices' };
  const SERVICE_DEFINITIONS = { a: { id: 'a', label: 'A' }, b: { id: 'b', label: 'B' }, c: { id: 'c', label: 'C' } };
  let serviceOrder = ['a', 'b', 'c'];
  let disabledServices = [];
  const stored = {}; const toasts = [];
  const window = { location: { href: 'https://example.test/x' } };
  function setStoredValue(k, v) { stored[k] = JSON.parse(JSON.stringify(v)); }
  function showToast(m) { toasts.push(m); }
  function renderFloatingButtonState() {}
  function renderDropdown() {}
  const serviceSettingsOpen = false;
  ${['sanitizeDisabledServices', 'getVisibleServices', 'commitServiceSettings', 'setServiceEnabled', 'moveService'].map(lift).join('\n')}
  ({
    sanitize: sanitizeDisabledServices, visible: () => getVisibleServices().map((s) => s.id),
    setEnabled: setServiceEnabled, move: moveService,
    state: () => ({ serviceOrder, disabledServices, stored, toasts })
  });
`;
const api = vm.runInNewContext(code, { URL, JSON, Array, Set, Object });

// sanitize: malformed -> defaults, unknown ids dropped, never all disabled
same(api.sanitize('nope'), []);
same(api.sanitize(null), []);
same(api.sanitize(['a', 'a', 'zzz', 7]), ['a']);
same(api.sanitize(['a', 'b', 'c']), []);

// toggling off hides the service (so Try All, which draws from the visible list, skips it)
assert.equal(api.setEnabled('b', false), true);
same(api.visible(), ['a', 'c']);
same(api.state().stored.disabledServices, ['b']);
// last enabled service cannot be disabled
assert.equal(api.setEnabled('a', false), true);
assert.equal(api.setEnabled('c', false), false);
same(api.visible(), ['c']);
assert.match(api.state().toasts.at(-1), /at least one/i);
assert.equal(api.setEnabled('b', true), true);
same(api.visible(), ['b', 'c']);

// reorder persists and respects bounds
assert.equal(api.move('c', -1), true);
same(api.state().serviceOrder, ['a', 'c', 'b']);
same(api.state().stored.serviceOrder, ['a', 'c', 'b']);
same(api.visible(), ['c', 'b']);
assert.equal(api.move('a', -1), false);
assert.equal(api.move('b', 1), false);

// export/import wiring is present in the source
assert.match(src, /serviceOrder,\n\s+disabledServices,\n\s+serviceHistory/);
assert.match(src, /parsed\.disabledServices/);
console.log('service-settings: ok');
