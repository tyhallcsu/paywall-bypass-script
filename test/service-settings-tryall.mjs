#!/usr/bin/env node
// Repro: disabling every service except the analysis-only one passes the "at least one on"
// guard but leaves Try All (which excludes analysis services) with nothing to open.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(ROOT, 'paywall-bypass.user.js'), 'utf8');
function lift(name) {
  const start = src.indexOf(`    function ${name}(`);
  assert.ok(start >= 0, `function ${name} missing`);
  return src.slice(start, src.indexOf('\n    }\n', start) + 7);
}
const code = `
  const STORAGE_KEYS = { serviceOrder: 'serviceOrder', disabledServices: 'disabledServices' };
  const SERVICE_DEFINITIONS = { a: { id: 'a', label: 'A', group: 'archive' }, w: { id: 'w', label: 'W', group: 'analysis' } };
  const SITE_BEST_SERVICE = {};
  let serviceOrder = ['a', 'w']; let disabledServices = [];
  const window = { location: { href: 'https://example.test/x', hostname: 'example.test' } };
  function setStoredValue() {} function showToast() {} function renderFloatingButtonState() {} function renderDropdown() {}
  function getBestServiceForCurrentSite() { return null; }
  const serviceSettingsOpen = false;
  ${['getVisibleServices', 'getPrioritizedServices', 'commitServiceSettings', 'setServiceEnabled'].map(lift).join('\n')}
  ({ off: (id) => setServiceEnabled(id, false), tryAll: () => getPrioritizedServices(false).map((s) => s.id) });
`;
const api = vm.runInNewContext(code, { URL, JSON, Array, Set, Object });
api.off('a');
assert.ok(api.tryAll().length > 0, 'Try All has no services after disabling all non-analysis services');
