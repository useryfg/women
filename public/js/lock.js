import { sha256Hex } from './crypto.js';

const PIN_KEY = 'women.pin.v1';
const UNLOCK_KEY = 'women.unlocked.v1';

export function hasPin() {
  return Boolean(localStorage.getItem(PIN_KEY));
}

export async function savePin(pin) {
  localStorage.setItem(PIN_KEY, await sha256Hex(`women:${pin}`));
}

export function removePin() {
  localStorage.removeItem(PIN_KEY);
  clearUnlocked();
}

export async function verifyPin(pin) {
  const stored = localStorage.getItem(PIN_KEY);
  if (!stored) return true;
  return stored === (await sha256Hex(`women:${pin}`));
}

export function markUnlocked() {
  try {
    sessionStorage.setItem(UNLOCK_KEY, '1');
  } catch {
    /* ignore */
  }
}

export function isUnlocked() {
  try {
    return sessionStorage.getItem(UNLOCK_KEY) === '1';
  } catch {
    return false;
  }
}

export function clearUnlocked() {
  try {
    sessionStorage.removeItem(UNLOCK_KEY);
  } catch {
    /* ignore */
  }
}

export function shouldLock() {
  return hasPin() && !isUnlocked();
}

export { PIN_KEY };
