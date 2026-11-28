const encoder = new TextEncoder();
const iterations = 100000; // Workers Web Crypto PBKDF2 iteration maximum.
const hex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
const unhex = str => Uint8Array.from(str.match(/../g), pair => parseInt(pair, 16));
export const randomSecret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const digest = async value => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));

async function derive(password, salt) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2', hash:'SHA-256', iterations, salt:unhex(salt)}, key, 256));
}
export async function hashPassword(password) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return 'pbkdf2-sha256$' + iterations + '$' + salt + '$' + await derive(password, salt);
}
export async function verifyPassword(password, hash) {
  const [scheme,count,salt,expected] = String(hash).split('$');
  if (scheme !== 'pbkdf2-sha256' || Number(count) !== iterations || !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{64}$/.test(expected)) return false;
  const actual = await derive(password, salt);
  let difference = 0;
  for (let index = 0; index < actual.length; index++) difference |= actual.charCodeAt(index) ^ expected.charCodeAt(index);
  return difference === 0;
}
export function strongPassword(value) {
  return typeof value === 'string' && value.length >= 8 && value.length <= 256 &&
    /[A-Z]/.test(value) && /[0-9]/.test(value) && /[^\p{L}\p{N}\s]/u.test(value);
}
