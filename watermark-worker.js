const { WatermarkError, embed, extract } = require('./watermark');

self.addEventListener('message', ({ data }) => {
  const { id, mode, image, text, strength } = data;

  try {
    const input = new Uint8Array(image);
    if (mode === 'extract') {
      self.postMessage({ id, result: extract(input) });
      return;
    }

    const output = embed(input, text, strength);
    const result = output.buffer.slice(output.byteOffset, output.byteOffset + output.byteLength);
    self.postMessage({ id, result }, [result]);
  } catch (error) {
    self.postMessage({
      id,
      error: error instanceof WatermarkError
        ? error.message
        : 'Gambar gagal diproses di perangkat ini.',
    });
  }
});
