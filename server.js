// JALUR SERVER (opsional): API Express menggunakan fungsi watermark.js yang sama; UI saat ini memproses lewat Web Worker.
const express = require('express');
const path = require('node:path');
const { WatermarkError, embed, extract } = require('./watermark');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '28mb' }));

// SERVER 1/3: Sajikan file antarmuka dan endpoint pemeriksaan kesehatan.
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/style.css', (req, res) => {
  res.sendFile(path.join(__dirname, 'style.css'));
});

app.get('/app.js', (req, res) => {
  res.sendFile(path.join(__dirname, 'app.js'));
});

app.get('/analysis.js', (req, res) => {
  res.sendFile(path.join(__dirname, 'analysis.js'));
});

app.get('/watermark-worker.js', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'watermark-worker.js'));
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Watermark API siap digunakan.' });
});

// SERVER 2/3: Terima Base64 dan parameter, validasi, panggil embed(), lalu kirim JPEG hasil.
app.post('/api/watermark/embed', (req, res, next) => {
  try {
    const { image, text, strength } = req.body || {};
    if (typeof image !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(image)) {
      throw new WatermarkError('Data gambar tidak valid.');
    }
    if (typeof text !== 'string' || text.length > 256) {
      throw new WatermarkError('Teks watermark tidak valid atau terlalu panjang.');
    }
    if (!Number.isInteger(strength) || strength < 1 || strength > 100) {
      throw new WatermarkError('Kekuatan watermark harus berupa angka antara 1 dan 100.');
    }

    const input = Buffer.from(image, 'base64');
    if (input.length === 0 || input.length > 20 * 1024 * 1024) {
      throw new WatermarkError('Ukuran gambar harus di bawah 20 MB.', 413);
    }

    const output = embed(input, text, strength);
    res.type('image/jpeg');
    res.set('Content-Disposition', 'attachment; filename="watermarked.jpg"');
    res.send(output);
  } catch (error) {
    next(error);
  }
});

// SERVER 3/3: Endpoint deteksi memanggil extract(); middleware mengubah error menjadi respons JSON.
app.post('/api/watermark/extract', (req, res, next) => {
  try {
    const { image } = req.body || {};
    if (typeof image !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(image)) {
      throw new WatermarkError('Data gambar tidak valid.');
    }

    const input = Buffer.from(image, 'base64');
    if (input.length === 0 || input.length > 20 * 1024 * 1024) {
      throw new WatermarkError('Ukuran gambar harus di bawah 20 MB.', 413);
    }

    res.json(extract(input));
  } catch (error) {
    next(error);
  }
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const status = error instanceof WatermarkError ? error.status : (error.status || 500);
  if (status >= 500) console.error('Kesalahan saat memproses permintaan:', error);
  res.status(status).json({
    error: error instanceof WatermarkError
      ? error.message
      : status === 413
        ? 'Ukuran permintaan terlalu besar.'
        : status === 400
          ? 'Format permintaan tidak valid.'
          : 'Terjadi kesalahan internal saat memproses gambar.',
  });
});

// SERVER START: Mulai API pada port yang ditentukan.
app.listen(PORT, () => {
  console.log(`Server berjalan pada port ${PORT}`);
});
