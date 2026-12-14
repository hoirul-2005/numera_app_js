/* NUMERA – API hasil bersama */
(function () {
  'use strict';
  const N = window.NUMERA;
  const KEY = 'numera.sharedResultsAdminKey';
  const isLocalHost = /^(localhost|127(?:\.\d{1,3}){3}|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})$/i.test(location.hostname)
    || location.hostname.endsWith('.local');
  const endpoint = new URL(
    window.NUMERA_RESULTS_ENDPOINT || (isLocalHost ? 'api/results.php' : '/api/results'),
    document.baseURI
  ).toString();

  async function request(url, options = {}) {
    let response;
    try {
      response = await fetch(url, { cache: 'no-store', ...options });
    } catch (error) {
      throw new Error('Server nilai tidak dapat dijangkau. Pastikan Apache dan MySQL berjalan.');
    }
    let body;
    try {
      body = await response.json();
    } catch (error) {
      throw new Error('Respons server nilai tidak valid.');
    }
    if (!response.ok) throw new Error(body.error || `Server nilai merespons HTTP ${response.status}.`);
    return body;
  }

  N.results = {
    adminKey() { return sessionStorage.getItem(KEY) || ''; },
    setAdminKey(key) { sessionStorage.setItem(KEY, key); },
    clearAdminKey() { sessionStorage.removeItem(KEY); },
    async submit(result) {
      return request(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ results: [result] })
      });
    },
    async sync(results) {
      const entries = Array.isArray(results) ? results : [];
      for (let index = 0; index < entries.length; index += 100) {
        await request(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ results: entries.slice(index, index + 100) })
        });
      }
    },
    async list(key = this.adminKey()) {
      const body = await request(endpoint, { headers: { 'X-Admin-Key': key } });
      if (!Array.isArray(body.results)) throw new Error('Format data hasil server tidak valid.');
      return body.results;
    },
    async remove(id, key = this.adminKey()) {
      return request(`${endpoint}?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'X-Admin-Key': key }
      });
    }
  };
})();
