# InvisiMark

Aplikasi watermark JPEG berbasis DCT dengan tampilan responsif untuk smartphone, tablet, dan laptop. Watermark disisipkan dan dideteksi langsung di browser menggunakan Web Worker; gambar tidak dikirim ke server.

## Menjalankan secara lokal

```powershell
npm.cmd install
npm.cmd run dev
```

Buka `http://localhost:3000`. Perintah dev membuat bundle Web Worker sebelum menjalankan server lokal.

Jalankan pengujian dengan `npm.cmd test`.

## Deploy ke Cloudflare Pages melalui Dashboard

Pastikan perubahan proyek sudah di-commit dan di-push ke repository GitHub.

1. Masuk ke Cloudflare Dashboard dan buka **Workers & Pages**.
2. Pilih **Create application → Pages → Connect to Git**.
3. Hubungkan GitHub jika diminta, lalu pilih repository InvisiMark dan branch produksi, biasanya `main`.
4. Pada pengaturan build, pilih **Framework preset: None**.
5. Isi **Build command** dengan `npm run build:pages`.
6. Isi **Build output directory** dengan `dist`, lalu buat proyek Pages.
7. Setelah status deployment berhasil, buka alamat `*.pages.dev` yang diberikan Cloudflare.

Setiap push ke branch yang dipilih akan memicu deployment baru. Untuk menggunakan domain sendiri, buka proyek Pages → **Custom domains** → tambahkan domain yang sudah dikelola di Cloudflare, lalu ikuti petunjuk DNS yang ditampilkan dashboard.

## Privasi dan batas perangkat

Pemrosesan dilakukan di perangkat pengguna, termasuk setelah situs dipublikasikan. Gambar tidak diunggah atau disimpan oleh server. JPEG hasil sisipan dapat diunduh setelah proses selesai. Batas resolusi saat ini adalah 25 megapiksel agar pemakaian memori tetap terkontrol.
