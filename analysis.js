// ALUR BANDINGKAN: Modul pendukung UI; menerima piksel asli dan hasil untuk menghitung perbedaan.
const STRIP_ROWS = 256;

function validatePair(rgbaA, rgbaB) {
  if (rgbaA.length !== rgbaB.length) {
    throw new Error('Ukuran citra tidak sama.');
  }
  if (rgbaA.length % 4 !== 0) {
    throw new Error('Data citra harus berformat RGBA.');
  }
}

function accumulateSse(rgbaA, rgbaB, start, end, sink) {
  let sse = sink.sse || 0;
  for (let i = start * 4; i < end * 4; i += 4) {
    const dr = rgbaA[i] - rgbaB[i];
    const dg = rgbaA[i + 1] - rgbaB[i + 1];
    const db = rgbaA[i + 2] - rgbaB[i + 2];
    sse += dr * dr + dg * dg + db * db;
  }
  sink.sse = sse;
  sink.pixels = (sink.pixels || 0) + (end - start);
  return sink;
}

// ALUR BANDINGKAN 1/3: Akumulasi PSNR per potongan agar perbandingan gambar besar lebih terkendali.
function createPsnrAccumulator() {
  const sink = { sse: 0, pixels: 0 };
  return {
    add(rgbaA, rgbaB, start, end) {
      validatePair(rgbaA, rgbaB);
      const from = start === undefined ? 0 : start;
      const to = end === undefined ? rgbaA.length / 4 : end;
      return accumulateSse(rgbaA, rgbaB, from, to, sink);
    },
    result() {
      const pixelCount = sink.pixels;
      const mse = pixelCount > 0 ? sink.sse / (pixelCount * 3) : 0;
      const equal = sink.sse === 0;
      return {
        equal,
        mse,
        pixelCount,
        psnr: equal ? null : 10 * Math.log10((255 * 255) / mse),
      };
    },
  };
}

function computePsnr(rgbaA, rgbaB) {
  validatePair(rgbaA, rgbaB);
  const pixelCount = rgbaA.length / 4;
  const sink = { sse: 0, pixels: 0 };
  const step = STRIP_ROWS * 1024;
  for (let offset = 0; offset < pixelCount; offset += step) {
    const end = Math.min(offset + step, pixelCount);
    accumulateSse(rgbaA, rgbaB, offset, end, sink);
  }
  const mse = sink.pixels > 0 ? sink.sse / (sink.pixels * 3) : 0;
  const equal = sink.sse === 0;
  return {
    equal,
    mse,
    pixelCount: sink.pixels,
    psnr: equal ? null : 10 * Math.log10((255 * 255) / mse),
  };
}

// ALUR BANDINGKAN 2/3: Buat peta visual selisih dan persentase piksel yang berubah.
function buildDiffMap(rgbaA, rgbaB, gain = 10, mode = 'grayscale') {
  validatePair(rgbaA, rgbaB);
  const out = new Uint8Array(rgbaA.length);
  const color = mode === 'color';
  for (let i = 0; i < rgbaA.length; i += 4) {
    const dr = rgbaA[i] - rgbaB[i];
    const dg = rgbaA[i + 1] - rgbaB[i + 1];
    const db = rgbaA[i + 2] - rgbaB[i + 2];
    const mag = (Math.abs(dr) + Math.abs(dg) + Math.abs(db)) / 3;
    let gray = Math.min(255, Math.max(0, Math.round(mag * gain)));
    let r = gray, g = gray, b = gray;
    if (color) {
      r = Math.min(255, Math.max(0, Math.round(dr * gain)));
      g = Math.min(255, Math.max(0, Math.round(128 - mag * gain * 0.5)));
      b = Math.min(255, Math.max(0, Math.round(-db * gain)));
    }
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
    out[i + 3] = 255;
  }
  return out;
}

function countChangedPixels(rgbaA, rgbaB, threshold = 6) {
  validatePair(rgbaA, rgbaB);
  const pixelCount = rgbaA.length / 4;
  let count = 0;
  for (let i = 0; i < rgbaA.length; i += 4) {
    if (
      Math.abs(rgbaA[i] - rgbaB[i]) > threshold ||
      Math.abs(rgbaA[i + 1] - rgbaB[i + 1]) > threshold ||
      Math.abs(rgbaA[i + 2] - rgbaB[i + 2]) > threshold
    ) {
      count += 1;
    }
  }
  return {
    count,
    total: pixelCount,
    percent: pixelCount > 0 ? (count / pixelCount) * 100 : 0,
  };
}

// ALUR SERTIFIKAT: Format hash SHA-256 dan susun data teks yang akan digambar menjadi sertifikat.
function toHex(buffer) {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}

function buildCertificateData({
  appName = 'InvisiMark',
  title = 'SERTIFIKAT BUKTI KEPEMILIKAN',
  text = '',
  confidence = 0,
  fileName = '',
  width = 0,
  height = 0,
  hash = '',
  dateTime = '',
  note = 'Dokumen ini bukti teknis bahwa gambar memuat watermark tersebut. Ini bukan dokumen hukum dan tidak membuktikan identitas pembuat.',
} = {}) {
  // Parameter berasal dari app.js; lines berisi teks sertifikat beserta posisi, gaya, dan warna.
  const confPct = Math.round(confidence * 100);
  const confTier = confidence >= 0.9 ? 'Tinggi' : confidence >= 0.7 ? 'Sedang' : 'Rendah';
  const hashLines = hash.match(/.{1,64}/g) || [''];
  const dimText = `${width} × ${height} piksel`;
  const lines = [
    { text: title, x: 400, y: 110, size: 26, bold: true, align: 'center', fill: '#176b49' },
    { text: appName, x: 400, y: 142, size: 16, bold: true, align: 'center', fill: '#23845c' },
    { text: '----------------------------------------', x: 400, y: 166, size: 12, bold: false, align: 'center', fill: '#c9cfca' },
    { text: 'Teks watermark', x: 80, y: 194, size: 11, bold: false, align: 'left', fill: '#78827c' },
    { text: text, x: 80, y: 214, size: 16, bold: true, align: 'left', fill: '#18251f' },
    { text: 'Tingkat keyakinan', x: 80, y: 246, size: 11, bold: false, align: 'left', fill: '#78827c' },
    { text: `${confPct}% (${confTier})`, x: 80, y: 266, size: 14, bold: true, align: 'left', fill: '#18251f' },
    { text: 'Nama berkas', x: 80, y: 298, size: 11, bold: false, align: 'left', fill: '#78827c' },
    { text: fileName, x: 80, y: 318, size: 13, bold: false, align: 'left', fill: '#18251f' },
    { text: 'Dimensi gambar', x: 80, y: 350, size: 11, bold: false, align: 'left', fill: '#78827c' },
    { text: dimText, x: 80, y: 370, size: 13, bold: false, align: 'left', fill: '#18251f' },
    { text: 'SHA-256 berkas asli', x: 80, y: 402, size: 11, bold: false, align: 'left', fill: '#78827c' },
    { text: hashLines[0], x: 80, y: 422, size: 10, bold: false, align: 'left', fill: '#18251f', mono: true },
  ];
  if (hashLines[1]) {
    lines.push({ text: hashLines[1], x: 80, y: 440, size: 10, bold: false, align: 'left', fill: '#18251f', mono: true });
  }
  lines.push(
    { text: '----------------------------------------', x: 400, y: 472, size: 12, bold: false, align: 'center', fill: '#c9cfca' },
    { text: 'Tanggal pemeriksaan', x: 80, y: 500, size: 11, bold: false, align: 'left', fill: '#78827c' },
    { text: dateTime, x: 80, y: 520, size: 13, bold: false, align: 'left', fill: '#18251f' },
    { text: note, x: 80, y: 558, size: 10, bold: false, align: 'left', fill: '#435148' },
  );
  return { width: 800, height: 640, lines };
}

// ALUR BANDINGKAN/SERTIFIKAT: Sediakan fungsi yang sama untuk browser dan pengujian Node.js.
if (typeof module !== 'undefined') {
  module.exports = {
    computePsnr,
    createPsnrAccumulator,
    buildDiffMap,
    countChangedPixels,
    toHex,
    buildCertificateData,
  };
} else {
  window.Analysis = {
    computePsnr,
    createPsnrAccumulator,
    buildDiffMap,
    countChangedPixels,
    toHex,
    buildCertificateData,
  };
}
