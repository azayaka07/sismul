const test = require('node:test');
const assert = require('node:assert/strict');
const jpeg = require('jpeg-js');
const { WatermarkError, embed, extract } = require('../watermark');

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

test('embeds and extracts a UTF-8 message from a JPEG', () => {
  const original = createJpeg(320, 320);
  const watermarked = embed(original, 'azaya-水@example.com', 60);
  const result = extract(watermarked);

  assert.deepEqual(result, {
    detected: true,
    valid: true,
    text: 'azaya-水@example.com',
  });
});

test('embeds and extracts at both ends of the strength range', () => {
  const original = createJpeg(256, 256);
  for (const strength of [1, 100]) {
    assert.deepEqual(extract(embed(original, 'test', strength)), {
      detected: true,
      valid: true,
      text: 'test',
    });
  }
});

test('reports when an image has no valid watermark', () => {
  assert.deepEqual(extract(createJpeg(256, 256)), { detected: false });
  assert.deepEqual(extract(createJpeg(8, 8)), { detected: false });
});

test('rejects a watermark that exceeds image capacity', () => {
  assert.throws(
    () => embed(createJpeg(64, 64), 'too much data for this image', 50),
    (error) => error instanceof WatermarkError && error.status === 422,
  );
});
