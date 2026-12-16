// Shared helpers for talking to Wikipedia / Wikidata politely.

// Wikimedia's User-Agent policy asks for a way to reach the operator: https://meta.wikimedia.org/wiki/User-Agent_policy
export const UA = 'EverySNL/1.0 (https://snl.chriswhong.com; data build for a static site)';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0;
export async function get(url, tries = 6) {
  for (let i = 0; ; i++) {
    const wait = last + 750 - Date.now(); // be polite: ~1 request / 0.75s
    if (wait > 0) await sleep(wait);
    last = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } });
    if (res.ok) return res;
    if (i >= tries || ![429, 500, 502, 503, 504].includes(res.status)) {
      throw new Error(`${res.status} ${res.statusText} for ${url}`);
    }
    const retryAfter = +res.headers.get('retry-after') || 0;
    await sleep(Math.max(retryAfter * 1000, 2000 * 2 ** i));
  }
}

export const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));
