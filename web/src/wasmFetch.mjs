// The wasm is code too: fetch it with its build-time sha384 (the browser refuses a changed file) and hand the bytes over.
// A 404 or an integrity failure means the page in this tab is older than the files on the server (the club's host
// installed a newer page): PAGE_OUTDATED, so the user is told to reload instead of seeing a generic error.
export async function fetchWasm(fetchImpl, url, integrity) {
  let res;
  try {
    res = await fetchImpl(url, { integrity, credentials: 'omit' });
  } catch (e) {
    throw Object.assign(new Error('PAGE_OUTDATED'), { code: 'PAGE_OUTDATED', cause: e });
  }
  if (!res.ok) throw Object.assign(new Error('PAGE_OUTDATED'), { code: 'PAGE_OUTDATED' });
  return new Uint8Array(await res.arrayBuffer());
}
