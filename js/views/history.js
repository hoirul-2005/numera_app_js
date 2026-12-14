/* NUMERA – Riwayat Kuis (siswa: milik sendiri; guru: semua) + hapus + ekspor */
(function () {
  'use strict';
  const N = window.NUMERA;
  let visibleHistory = [], sharedError = '';

  function mergeHistory(local, shared) {
    const combined = new Map(local.map((entry) => [String(entry.id), entry]));
    shared.forEach((entry) => combined.set(String(entry.id), { ...entry, _shared: true }));
    return Array.from(combined.values()).sort((a, b) => Number(b.t) - Number(a.t));
  }

  N.hist = {
    forUser(u) {
      const all = N.db.get('history', []);
      if (!u) return all.filter((h) => h.userId === 'guest');
      return N.isAdminRole(u.role) ? all : all.filter((h) => h.userId === u.id);
    },
    remove(id, u) {
      const all = N.db.get('history', []), h = all.find((x) => N.sameId(x.id, id));
      if (!h || (u ? (!N.isAdminRole(u.role) && h.userId !== u.id) : h.userId !== 'guest')) return false; // pengguna tanpa login hanya boleh menghapus riwayat di perangkat ini
      N.db.set('history', all.filter((x) => !N.sameId(x.id, id)));
      N.audit('hapus_riwayat', `${h.username} ${h.type} ${h.score}`);
      return true;
    },
    rows(list, withName) {
      return [['Tanggal', ...(withName ? ['Nama', 'Username'] : []), 'Jenis', 'Benar', 'Total', 'Nilai', 'Status']]
        .concat(list.map((h) => [N.fmtDate(h.t), ...(withName ? [h.name, h.username] : []), h.type, h.correct, h.total, h.score, h.status]));
    },
    table(list, withName, canDelete = true) {
      if (!list.length) return '<div class="card center"><div style="font-size:3rem">📭</div><p>Belum ada riwayat kuis.</p></div>';
      return `<div class="tw"><table><thead><tr><th>Tanggal</th>${withName ? '<th>Nama</th>' : ''}<th>Jenis</th><th>Benar</th><th>Nilai</th><th>Status</th>${canDelete ? '<th>Aksi</th>' : ''}</tr></thead><tbody>
        ${list.map((h) => `<tr><td>${N.fmtDate(h.t)}</td>${withName ? `<td>${N.esc(h.name)} <span class="muted">(${N.esc(h.username)})</span></td>` : ''}<td>${N.esc(h.type)}</td><td>${h.correct}/${h.total}</td><td><b>${h.score}</b></td><td><span class="pill ${h.status === 'Tuntas' ? 'ok' : 'no'}">${N.esc(h.status)}</span></td>${canDelete ? `<td><button type="button" class="btn btn-sm btn-r" data-del="${N.esc(h.id)}" aria-label="Hapus riwayat">${h._shared ? '🗑️ Hapus server' : '🗑️ Hapus'}</button></td>` : ''}</tr>`).join('')}
        </tbody></table></div>`;
    },
    /* pasang tombol hapus; refresh() dipanggil setelah berhasil */
    bindDelete(root, refresh, records) {
      N.$$('[data-del]', root).forEach((b) => b.addEventListener('click', async () => {
        if (!(await N.confirm('Hapus riwayat kuis ini? Tindakan tidak bisa dibatalkan.'))) return;
        const row = (records || N.db.get('history', [])).find((item) => N.sameId(item.id, b.dataset.del));
        if (row && row._shared && N.auth.isGuru()) {
          try {
            await N.results.remove(row.id);
            N.hist.remove(row.id, N.auth.current());
            N.toast('Riwayat dihapus dari server bersama.');
            refresh();
          } catch (error) {
            console.error(error);
            N.toast('Riwayat tidak dapat dihapus dari server: ' + error.message, 'bad');
          }
          return;
        }
        if (N.hist.remove(b.dataset.del, N.auth.current())) { N.toast('Riwayat dihapus.'); refresh(); } else N.toast('Tidak diizinkan.', 'bad');
      }));
    }
  };

  N.views.riwayat = {
    async render() {
      const u = N.auth.current(), list = N.hist.forUser(u), guru = !!u && N.isAdminRole(u.role);
      visibleHistory = list;
      sharedError = '';
      if (guru && N.results.adminKey()) {
        try {
          await N.results.sync(N.db.get('history', []));
          visibleHistory = mergeHistory(list, await N.results.list());
        } catch (error) {
          sharedError = error.message;
          if (error.message.includes('Kunci admin server')) N.results.clearAdminKey();
        }
      }
      const currentList = guru ? visibleHistory : list;
      const best = currentList.length ? Math.max(...currentList.map((h) => h.score)) : '-';
      const serverNotice = guru
        ? `<div class="${sharedError ? 'err' : 'info'}">${sharedError ? N.esc(sharedError) : N.results.adminKey() ? 'Menampilkan hasil dari server bersama dan perangkat ini.' : 'Untuk memuat hasil dari perangkat lain, hubungkan kunci admin server melalui tab Rekap Nilai di Dashboard Admin.'} <a href="#/admin">Buka Dashboard Admin</a></div>`
        : '';
      return `<h2>📜 Riwayat Kuis ${guru ? '(Semua Siswa)' : ''}</h2>
        ${serverNotice}<div class="row between" style="margin-bottom:14px"><div class="row"><span class="pill">Percobaan: ${currentList.length}</span><span class="pill ok">Nilai tertinggi: ${best}</span></div>${N.exp.buttons()}</div>
        ${N.hist.table(currentList, guru)}`;
    },
    mount(root) {
      const u = N.auth.current(), guru = !!u && N.isAdminRole(u.role);
      const list = guru ? visibleHistory : N.hist.forUser(u);
      N.exp.bind(root, 'riwayat-kuis', 'Riwayat Kuis NUMERA', () => N.hist.rows(list, guru));
      N.hist.bindDelete(root, () => N.render(), list);
    }
  };
})();
