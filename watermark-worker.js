// ALUR 5/8: Worker memuat implementasi DCT dari watermark.js; proses berjalan terpisah dari UI.
const { WatermarkError, embed, extract } = require('./watermark');

// ALUR 5/8: Terima buffer JPEG dari app.js, pilih embed/extract, lalu teruskan hasil atau error kembali.
self.addEventListener('message', ({ data }) => {
  // data adalah paket dari app.js; image berupa ArrayBuffer JPEG.
  const { id, mode, image, text, strength } = data;

  try {
    // input mengubah buffer menjadi byte yang dipahami fungsi embed/extract.
    const input = new Uint8Array(image);
    if (mode === 'extract') {
      self.postMessage({ id, result: extract(input) });
      return;
    }

    // output adalah byte JPEG hasil; result mengambil buffer tepat sesuai rentang byte output.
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
