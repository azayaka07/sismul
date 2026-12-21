// PENGUJIAN: Uji fungsi pendukung yang dipakai app.js untuk perbandingan dan sertifikat.
const test = require('node:test');
const assert = require('node:assert/strict');
const Analysis = require('../analysis');

// DATA UJI: Generator pasangan citra RGBA dengan nilai piksel yang terkontrol.
function rgba(width, height, r, g, b) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  }
  return data;
}

// SKENARIO: Periksa metrik PSNR, peta selisih, piksel berubah, hash, dan data sertifikat.
test('computePsnr citra identik menghasilkan tak hingga', () => {
  const a = rgba(64, 64, 100, 150, 200);
  const result = Analysis.computePsnr(a, a);
  assert.strictEqual(result.equal, true);
  assert.strictEqual(result.mse, 0);
  assert.strictEqual(result.psnr, null);
  assert.strictEqual(result.pixelCount, 64 * 64);
});

test('computePsnr citra berbeda menghasilkan PSNR terdefinisi', () => {
  const a = rgba(64, 64, 100, 150, 200);
  const b = rgba(64, 64, 110, 140, 190);
  const result = Analysis.computePsnr(a, b);
  assert.strictEqual(result.equal, false);
  assert.ok(Number.isFinite(result.psnr));
  assert.ok(result.psnr > 0);
});

test('computePsnr memproses per strip dengan akumulator', () => {
  const acc = Analysis.createPsnrAccumulator();
  const a = rgba(8, 8, 100, 100, 100);
  const b = rgba(8, 8, 90, 100, 100);
  acc.add(a, b);
  acc.add(a, b);
  const result = acc.result();
  assert.strictEqual(result.equal, false);
  assert.ok(Number.isFinite(result.psnr));
  assert.strictEqual(result.pixelCount, 8 * 8 * 2);
});

test('computePsnr melaporkan error pada ukuran yang tidak sama', () => {
  assert.throws(() => Analysis.computePsnr(rgba(8, 8, 0, 0, 0), rgba(4, 4, 0, 0, 0)));
});

test('buildDiffMap mengembalikan RGBA dengan panjang sama', () => {
  const a = rgba(16, 16, 100, 100, 100);
  const b = rgba(16, 16, 110, 100, 100);
  const out = Analysis.buildDiffMap(a, b);
  assert.ok(out instanceof Uint8Array);
  assert.strictEqual(out.length, a.length);
  for (let i = 0; i < out.length; i += 4) {
    assert.strictEqual(out[i + 3], 255);
  }
});

test('buildDiffMap gain mempengaruhi kecerahan', () => {
  const a = rgba(4, 4, 100, 100, 100);
  const b = rgba(4, 4, 120, 100, 100);
  const low = Analysis.buildDiffMap(a, b, 1, 'grayscale');
  const high = Analysis.buildDiffMap(a, b, 30, 'grayscale');
  assert.ok(high[0] > low[0]);
});

test('buildDiffMap skala warna berbeda dari grayscale', () => {
  const a = rgba(4, 4, 100, 100, 100);
  const b = rgba(4, 4, 130, 100, 100);
  const gray = Analysis.buildDiffMap(a, b, 10, 'grayscale');
  const color = Analysis.buildDiffMap(a, b, 10, 'color');
  let differs = 0;
  for (let i = 0; i < color.length; i += 1) {
    if (color[i] !== gray[i]) differs += 1;
  }
  assert.ok(differs > 0);
});

test('countChangedPixels citra identik nol', () => {
  const a = rgba(16, 16, 50, 60, 70);
  const result = Analysis.countChangedPixels(a, a);
  assert.strictEqual(result.count, 0);
  assert.strictEqual(result.total, 16 * 16);
  assert.strictEqual(result.percent, 0);
});

test('countChangedPixels hitung piksel yang berbeda', () => {
  const a = rgba(16, 16, 50, 60, 70);
  const b = rgba(16, 16, 50, 60, 70);
  b[0] = 200;
  const result = Analysis.countChangedPixels(a, b);
  assert.strictEqual(result.count, 1);
  assert.ok(result.percent > 0);
});

test('toHex encode bytes menjadi heksadesimal', () => {
  assert.strictEqual(Analysis.toHex(new Uint8Array([0, 1, 255, 16]).buffer), '0001ff10');
  assert.strictEqual(Analysis.toHex(new Uint8Array([]).buffer), '');
});

test('buildCertificateData berisi semua elemen sertifikat', () => {
  const data = Analysis.buildCertificateData({
    text: 'nama@contoh.com',
    confidence: 0.95,
    fileName: 'foto.jpg',
    width: 800,
    height: 600,
    hash: 'abcd1234efgh5678',
    dateTime: '20/12/2026, 07:00 (2026-12-20T07:00:00Z)',
  });
  assert.strictEqual(data.width, 800);
  assert.strictEqual(data.height, 640);
  assert.ok(Array.isArray(data.lines));
  const text = data.lines.map((l) => l.text).join('|');
  assert.ok(text.includes('InvisiMark'));
  assert.ok(text.includes('SERTIFIKAT'));
  assert.ok(text.includes('nama@contoh.com'));
  assert.ok(text.includes('95%'));
  assert.ok(text.includes('Tinggi'));
  assert.ok(text.includes('foto.jpg'));
  assert.ok(text.includes('800 × 600 piksel'));
  assert.ok(text.includes('abcd1234efgh5678'));
  assert.ok(text.includes('20/12/2026'));
  assert.ok(text.includes('2026-12-20T07:00:00Z'));
  assert.ok(text.includes('bukan dokumen hukum'));
});

test('buildCertificateData membagi hash panjang menjadi dua baris', () => {
  const longHash = 'a'.repeat(100);
  const data = Analysis.buildCertificateData({ hash: longHash });
  const joined = data.lines.map((l) => l.text).join('|');
  assert.ok(joined.includes(longHash.slice(0, 64)));
  assert.ok(joined.includes(longHash.slice(64)));
});

test('buildCertificateData default confidence rendah di bawah 70%', () => {
  const data = Analysis.buildCertificateData({ confidence: 0.5, text: 'x' });
  const text = data.lines.map((l) => l.text).join('|');
  assert.ok(text.includes('50%'));
  assert.ok(text.includes('Rendah'));
});
