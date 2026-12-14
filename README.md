# NUMERA (Pecahan Senilai)

Media pembelajaran matematika interaktif untuk siswa kelas IV SD/MI. Antarmuka menggunakan HTML5 + CSS3 + JavaScript ES6+ murni; sinkronisasi hasil lintas perangkat mendukung PHP + MySQL (XAMPP/hosting PHP) atau Vercel Functions + MySQL online.

## Cara menjalankan
1. Jalankan Apache dan MySQL dari XAMPP, lalu buka aplikasi lewat `http://localhost/media_belajar_js_zahra/`. PHP API tidak bekerja melalui `file://` atau server statis.
2. Buat tabel dan database dengan menjalankan `api/schema.sql` melalui phpMyAdmin atau MySQL.
3. Salin `api/config.example.php` menjadi `api/config.local.php`. Atur kredensial database, `db_port` bila memakai port selain 3306, dan isi `admin_key` dengan kunci acak rahasia. File lokal ini diabaikan Git.
4. Semua siswa dan guru harus membuka aplikasi dari alamat situs yang sama. Hasil baru dikirim ke MySQL; data lokal lama akan disalin ke server saat guru menghubungkan tab Rekap Nilai atau Riwayat Kuis.
5. Butuh internet hanya untuk font Google (Fredoka/Nunito) dan video YouTube.

Contoh membuat kunci acak pada terminal PHP: `php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"`. Jangan membagikan kunci admin server kepada siswa.

### Deploy ke Vercel
Vercel menjalankan API Node.js di `api/results.js`; file tersebut memakai tabel MySQL yang sama. MySQL XAMPP di laptop tidak dapat dipakai sebagai database online. Untuk opsi tanpa biaya awal, Vercel Marketplace mencantumkan **TiDB Cloud Serverless** dengan free plan; TiDB kompatibel dengan protokol MySQL, tetapi bukan layanan MySQL Oracle. Periksa kuota dan ketentuan terbaru penyedia sebelum dipakai. Pilih database online yang mengizinkan koneksi dari Vercel, lalu:
1. Commit dan push perubahan ini ke repository GitHub, kemudian import repository tersebut ke Vercel (atau deploy folder proyek memakai Vercel CLI setelah login).
2. Buat cluster/database TiDB Cloud Serverless melalui [Vercel Marketplace](https://vercel.com/marketplace/tidb) atau layanan MySQL online lain. Pada SQL editor database, jalankan `api/schema-vercel.sql`.
3. Tambahkan environment variables di Vercel (Production, Preview, atau Development sesuai kebutuhan): `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_SSL` (`true` jika penyedia mewajibkan TLS), opsional `MYSQL_SSL_CA` jika diberi sertifikat CA khusus, dan `NUMERA_ADMIN_KEY` (kunci acak rahasia). Jika integrasi database memberi nama variabel berbeda, salin nilainya ke nama yang API harapkan.
4. Deploy ulang setelah environment variables ditambahkan. Guru membuka tab Rekap Nilai/Riwayat Kuis dan memasukkan nilai `NUMERA_ADMIN_KEY`.
5. Untuk memakai domain sendiri, atur DNS di Vercel. Frontend dan API harus berada pada origin yang sama.

Jangan memasukkan kredensial database atau `NUMERA_ADMIN_KEY` ke file frontend, Git, atau chat. Hosting Vercel baru siap menerima hasil setelah MySQL online dan environment variables sudah dikonfigurasi.


## Fitur
- **Beranda, Cerita "Ayo, Berbagi Pizza!"** (pertanyaan pemantik + pop-up kesimpulan), **Materi** (arsiran 1/2, 2/4, 3/6 + pizza interaktif), **Cara Menghitung** (simulasi bertahap, pembilang kuning, penyebut biru, panah animasi).
- **Perpustakaan File & Video** (Materi) dan **Video Pembelajaran**: pratinjau PDF/gambar/teks, pemutar video dengan **Mode Proyektor** (layar penuh, tombol besar: putar/jeda, mundur/maju 10 dtk, geser, volume, kecepatan). Pintasan: Spasi, ← →.
- **Ayo Berlatih** & **Evaluasi**: siswa tanpa akun mengisi nama sebelum mulai; nama tampil selama pengerjaan dan dicatat bersama hasil. Ada umpan balik suara + konfeti. Evaluasi 5 soal, `Nilai = (Benar / 5) * 100`, tuntas bila nilai ≥ 75 (ubah pengaturan di Dashboard Guru).
- **Riwayat kuis**: lihat, hapus, ekspor CSV / Excel / PDF (siswa: milik sendiri; guru: semua hasil pada penyimpanan yang terhubung).
- **Dashboard Guru**: ringkasan, Kelola Menu Navigasi (tambah/edit/urut/sembunyikan/hapus tombol tambahan), CMS Materi, File & Video (unggah **format apa pun** atau tautan/YouTube), Bank Soal (tambah/edit/hapus), Rekap Evaluasi + hasil Latihan terpisah dan ekspor (CSV/Excel/PDF), Riwayat seluruh siswa, Audit Log. Hasil siswa tanpa akun juga dikirim ke server dan memakai username `tanpa-akun`. Guru menghubungkan rekap dengan kunci admin server dari tab Rekap Nilai atau Riwayat Kuis.
- **Alur / petunjuk penggunaan**: admin/guru dapat mengubah petunjuk per langkah di tab Tema & Kelas; petunjuk ditampilkan di Beranda, Ayo Berlatih, dan Evaluasi.
- **Musik latar**: gunakan tombol 🎵 di pojok kanan bawah untuk putar/jeda. Musik diputar berulang pada volume 40% dan hanya mulai setelah tombol ditekan.
- Tombol **🔊** (suara) dan **🔎 A+** (teks besar untuk proyektor) di header.

## Keamanan
- Password di-hash **PBKDF2-SHA256 (100.000 iterasi) + salt unik** (simulasi bcrypt/Argon2).
- **Rate limit**: 5 kali gagal → akun terkunci 15 menit. **Pesan error seragam** ("Username atau password salah.").
- **MFA** khusus guru (kode 6 digit berbasis waktu, simulasi TOTP).
- **RBAC**: rute dijaga (`js/app.js`); siswa tidak bisa membuka Dashboard Guru atau menghapus riwayat orang lain.
- **Sesi**: token acak, kedaluwarsa setelah 60 menit tidak aktif. *Catatan jujur:* JavaScript di browser **tidak dapat membuat cookie HttpOnly** (hanya server yang bisa), jadi sesi disimpan di `sessionStorage`. Saat memakai backend nyata, ganti dengan `Set-Cookie: HttpOnly; Secure; SameSite=Strict` dan verifikasi di server.
- **Audit log** aktivitas guru/akses ditolak; ekspor CSV dilindungi dari formula injection; semua input di-escape (anti-XSS).
- Login/akun aplikasi tetap tersimpan lokal di browser dan belum diverifikasi oleh server. Pembacaan nilai bersama dilindungi `admin_key` di konfigurasi PHP atau `NUMERA_ADMIN_KEY` di environment Vercel; ini merupakan satu kunci bersama, bukan akun admin server individual. Simpan konfigurasi di luar Git dan gunakan HTTPS bila situs diakses melalui jaringan.
- Pengiriman nilai berasal dari browser dan dapat dimanipulasi; sistem ini untuk media belajar, bukan penilaian berisiko tinggi atau sumber nilai yang tidak dapat disangkal.

## Struktur
```
index.html
css/style.css
js/core.js       namespace, util, localStorage (N.db), IndexedDB (N.media), audit
js/data.js       data awal materi & bank soal
js/security.js   hash, rate limit, MFA, sesi, register
js/results.js    pengiriman hasil dan pembacaan hasil server bersama
api/results.php  API PHP untuk menyimpan/membaca hasil
api/results.js   Vercel Function untuk menyimpan/membaca hasil
api/schema.sql   skema MySQL
api/schema-vercel.sql  skema MySQL pada database managed
js/export.js     CSV / Excel / PDF (cetak)
js/ui.js         toast, modal, suara, konfeti, pizza SVG, pecahan berwarna
js/views/*.js    halaman (home, story, materi, video, hitung, quiz, history, auth, admin, media)
js/app.js        router + guard RBAC + inisialisasi
```

## Catatan
- Materi, akun, pengaturan, dan file media masih tersimpan **per browser/perangkat** (localStorage + IndexedDB). Hasil kuis tersimpan lokal sekaligus dikirim ke server bersama. Jika server tidak tersedia, salinan lokal tetap disimpan dan aplikasi menampilkan pemberitahuan gagal sinkron.
- Untuk Vercel, URL API dipilih otomatis dan memakai `api/results.js`; pada localhost/IP privat frontend tetap memakai `api/results.php`.
- Server menyimpan paling banyak 10.000 hasil terbaru untuk ditampilkan pada Rekap/Riwayat. Hasil lokal lama tidak dihapus; penyelarasan memakai ID unik agar dapat diulang tanpa membuat duplikat.
- Video yang diunggah disimpan di IndexedDB; peramban memutar mp4/webm/mov dengan baik, sedangkan .mkv/.avi tertentu mungkin tidak didukung peramban (aplikasi menampilkan tombol unduh).
- Reset semua data: hapus data situs di pengaturan browser.
