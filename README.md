# InvisiMark

Aplikasi watermark JPEG berbasis DCT dengan server Node.js dan antarmuka responsif untuk ponsel, tablet, serta desktop.

## Menjalankan secara lokal

```powershell
npm.cmd install
npm.cmd run dev
```

Buka URL yang ditampilkan server di browser. Jika port `3000` sedang dipakai, pilih port lain:

```powershell
$env:PORT = "3001"
npm.cmd run dev
```

Jalankan pengujian dengan `npm.cmd test`.

## Deploy ke Render

Repository ini sudah menyertakan [render.yaml](./render.yaml) untuk mengatur build, server Node.js, dan health check.

1. Unggah proyek ke repository GitHub. Jangan sertakan folder `node_modules`.
2. Buat akun di Render dan hubungkan akun GitHub Anda.
3. Di Render, pilih **New + → Blueprint**, lalu pilih repository proyek ini.
4. Pastikan konfigurasi layanan yang ditemukan bernama `invisimark`, lalu buat layanan.
5. Setelah proses deploy berhasil, buka URL `.onrender.com` yang diberikan Render. Bagikan URL tersebut agar dapat dibuka dari smartphone, tablet, dan laptop.

Setiap push ke branch yang terhubung akan memicu deploy baru. Jika menggunakan layanan gratis, layanan dapat tertidur setelah tidak digunakan dan permintaan pertama berikutnya mungkin perlu menunggu server aktif kembali.

## Privasi gambar

Saat menggunakan fitur sisipkan atau deteksi, gambar dikirim ke server untuk diproses dan tidak disimpan oleh aplikasi. Saat aplikasi sudah dipublikasikan, pemrosesan berlangsung di server Render, bukan hanya di perangkat pengguna. Jangan unggah gambar sensitif jika Anda belum meninjau kebijakan privasi dan batas penggunaan hosting.
