// PENGUJIAN: Buat JPEG contoh, lalu uji penyisipan dan deteksi melalui watermark.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const jpeg = require('jpeg-js');
const { WatermarkError, embed, extract } = require('../watermark');

// DATA UJI: Generator tekstur JPEG dan utilitas untuk menguji kasus berhasil/gagal.
function createJpeg(width, height) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      const texture = (x * 29 + y * 43 + x * y * 7) % 80;
      data[offset] = 90 + texture;
      data[offset + 1] = 80 + ((texture * 3) % 100);
      data[offset + 2] = 100 + ((texture * 2) % 90);
      data[offset + 3] = 255;
    }
  }
  return jpeg.encode({ data, width, height }, 92).data;
}

function xorshift(seed) {
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 7;
    seed ^= seed << 17;
    return (seed >>> 0) / 4294967296;
  };
}

test('embeds and extracts a UTF-8 message from a JPEG', () => {
  const original = createJpeg(320, 320);
  const watermarked = embed(original, 'azaya-水@example.com', 60);
  const result = extract(watermarked);

  assert.strictEqual(result.detected, true);
  assert.strictEqual(result.valid, true);
  assert.strictEqual(result.text, 'azaya-水@example.com');
  assert.ok(Number.isFinite(result.confidence));
  assert.ok(result.confidence >= 0 && result.confidence <= 1);
});

test('embeds and extracts at both ends of the strength range', () => {
  const original = createJpeg(256, 256);
  for (const strength of [1, 100]) {
    const result = extract(embed(original, 'test', strength));
    assert.strictEqual(result.detected, true);
    assert.strictEqual(result.valid, true);
    assert.strictEqual(result.text, 'test');
    assert.ok(Number.isFinite(result.confidence));
    assert.ok(result.confidence >= 0 && result.confidence <= 1);
  }
});

test('reports when an image has no valid watermark', () => {
  assert.deepEqual(extract(createJpeg(256, 256)), { detected: false });
  assert.deepEqual(extract(createJpeg(8, 8)), { detected: false });
});

test('image without watermark stays detected false', () => {
  const result = extract(createJpeg(512, 512));
  assert.strictEqual(result.detected, false);
  assert.strictEqual(result.valid, undefined);
  assert.strictEqual(result.text, undefined);
  assert.strictEqual(result.confidence, undefined);
});

test('rejects a watermark that exceeds image capacity', () => {
  assert.throws(
    () => embed(createJpeg(64, 64), 'too much data for this image', 50),
    (error) => error instanceof WatermarkError && error.status === 422,
  );
});

test('keyakinan turun saat gambar diberi noise', () => {
  const original = createJpeg(320, 320);
  const text = 'noise-check@example.com';
  const watermarked = embed(original, text, 100);
  const clean = extract(watermarked);

  const decoded = jpeg.decode(watermarked, { useTArray: true });
  const rng = xorshift(42);
  const pixelCount = decoded.width * decoded.height;
  const flipCount = Math.floor(pixelCount * 0.05);
  for (let i = 0; i < flipCount; i += 1) {
    const base = Math.floor(rng() * pixelCount) * 4;
    decoded.data[base + Math.floor(rng() * 3)] ^= 0xff;
  }
  const noisy = jpeg.encode(decoded, 92).data;
  const result = extract(noisy);

  assert.strictEqual(result.detected, true);
  assert.ok(Number.isFinite(result.confidence));
  assert.ok(result.confidence >= 0 && result.confidence <= 1);
  assert.ok(result.confidence < clean.confidence);
});

test('keyakinan turun setelah kompresi ulang berat', () => {
  const original = createJpeg(320, 320);
  const text = 'recompress-check@example.com';
  const watermarked = embed(original, text, 100);
  const clean = extract(watermarked);

  const decoded = jpeg.decode(watermarked, { useTArray: true });
  const heavy = jpeg.encode(decoded, 30).data;
  const result = extract(heavy);

  assert.strictEqual(result.detected, true);
  assert.ok(Number.isFinite(result.confidence));
  assert.ok(result.confidence >= 0 && result.confidence <= 1);
  assert.ok(result.confidence < clean.confidence);
});
