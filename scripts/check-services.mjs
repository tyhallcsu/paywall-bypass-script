#!/usr/bin/env node
// Guards against re-adding dead services (issue #6): PaywallBuster must not appear in the
// userscript service catalog, default order, referrer list, or services.json.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEAD = /paywall_?buster/i;
const errors = [];

// The @name/@downloadURL headers keep the historical v1.3.0 title on purpose, so scan the body only.
const script = readFileSync(join(ROOT, 'paywall-bypass.user.js'), 'utf8')
  .replace(/\/\/ ==UserScript==[\s\S]*?\/\/ ==\/UserScript==/, '');
if (DEAD.test(script)) errors.push('paywall-bypass.user.js body still references PaywallBuster');

const services = JSON.parse(readFileSync(join(ROOT, 'services.json'), 'utf8'));
if (DEAD.test(JSON.stringify(services))) errors.push('services.json still lists PaywallBuster');

if (errors.length) {
  console.error(errors.map((e) => `FAIL: ${e}`).join('\n'));
  process.exit(1);
}
console.log('check-services: ok');
