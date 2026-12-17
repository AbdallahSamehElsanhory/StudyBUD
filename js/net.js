// Shared network helper: timeout + retry with exponential backoff.
export async function fetchJSON(url, { timeout = 10000, retries = 2 } = {}) {
  let err;
  for (let i = 0; i <= retries; i++) {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await fetch(url, { signal: ctl.signal }); clearTimeout(to);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) { clearTimeout(to); err = e; if (i < retries) await new Promise((r) => setTimeout(r, 600 * 2 ** i)); }
  }
  throw err;
}
