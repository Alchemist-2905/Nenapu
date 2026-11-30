'use strict';
/**
 * Single gate for every secret key the app could use.
 *
 * Nenapu runs fully without keys: built-in Kannada rules, browser speech, bundled
 * voice clips. Keys are IGNORED unless NENAPU_ENABLE_KEYS=1 is set explicitly, so a
 * key that happens to exist on the computer (e.g. ANTHROPIC_API_KEY) is never used.
 * docker-compose.yml passes no keys into the container at all.
 */
function keysEnabled() {
  return process.env.NENAPU_ENABLE_KEYS === '1';
}

/** Returns the key's value only when keys are explicitly enabled; otherwise ''. */
function getKey(name) {
  if (!keysEnabled()) return '';
  return String(process.env[name] || '').trim();
}

module.exports = { keysEnabled, getKey };
