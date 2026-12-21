// ALUR 6/8: Modul inti yang dipanggil worker. Dekode JPEG menjadi piksel untuk membaca/menulis bit watermark di blok 8×8.
const jpeg = require('jpeg-js');

const blockSize = 8;
const repetition = 5;
const magic = [0x49, 0x4d];
const maxMessageBytes = 256;
const maximumPixels = 25_000_000;

const basisA = createBasis(2, 3);
const basisB = createBasis(3, 2);
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) {
    crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
  }
  return crc >>> 0;
});

// ALUR 6A: Siapkan basis DCT dan jenis error yang dapat diteruskan ke antarmuka.
class WatermarkError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'WatermarkError';
    this.status = status;
  }
}

function createBasis(u, v) {
  const basis = new Float64Array(blockSize * blockSize);
  const scaleU = u === 0 ? Math.sqrt(1 / blockSize) : Math.sqrt(2 / blockSize);
  const scaleV = v === 0 ? Math.sqrt(1 / blockSize) : Math.sqrt(2 / blockSize);

  for (let y = 0; y < blockSize; y += 1) {
    for (let x = 0; x < blockSize; x += 1) {
      basis[y * blockSize + x] = scaleU * scaleV
        * Math.cos(((2 * x + 1) * u * Math.PI) / (2 * blockSize))
        * Math.cos(((2 * y + 1) * v * Math.PI) / (2 * blockSize));
    }
  }

  return basis;
}

// ALUR 6B: Ubah teks menjadi byte, tambahkan header panjang dan CRC agar hasil deteksi bisa divalidasi.
function calculateCrc(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeFrame(text) {
  const payload = new TextEncoder().encode(text);
  if (payload.length === 0) {
    throw new WatermarkError('Teks watermark tidak boleh kosong.');
  }
  if (payload.length > maxMessageBytes) {
    throw new WatermarkError('Teks watermark terlalu panjang setelah dikodekan.');
  }

  const frame = new Uint8Array(magic.length + 2 + payload.length + 4);
  frame.set(magic, 0);
  frame[2] = (payload.length >>> 8) & 0xff;
  frame[3] = payload.length & 0xff;
  frame.set(payload, 4);
  const crc = calculateCrc(frame.subarray(0, 4 + payload.length));
  const crcOffset = 4 + payload.length;
  frame[crcOffset] = (crc >>> 24) & 0xff;
  frame[crcOffset + 1] = (crc >>> 16) & 0xff;
  frame[crcOffset + 2] = (crc >>> 8) & 0xff;
  frame[crcOffset + 3] = crc & 0xff;
  return frame;
}

// ALUR 6C: Validasi/dekode JPEG, lalu hitung perbedaan koefisien DCT tiap blok untuk mewakili bit.
function decodeJpeg(input) {
  if (!(input instanceof Uint8Array) || input.length < 4 || input[0] !== 0xff || input[1] !== 0xd8) {
    throw new WatermarkError('Gambar tidak dapat dibaca sebagai JPEG.');
  }

  let image;
  try {
    image = jpeg.decode(input, {
      useTArray: true,
      maxResolutionInMP: maximumPixels / 1_000_000,
      maxMemoryUsageInMB: 512,
    });
  } catch {
    throw new WatermarkError('Gambar JPEG rusak atau tidak dapat dibaca.');
  }

  if (!image || !Number.isInteger(image.width) || !Number.isInteger(image.height)
    || image.width < blockSize || image.height < blockSize
    || image.width * image.height > maximumPixels) {
    throw new WatermarkError('Ukuran gambar JPEG tidak didukung.');
  }

  return image;
}

function getBlockCoordinates(blockIndex, blocksWide) {
  return {
    startX: (blockIndex % blocksWide) * blockSize,
    startY: Math.floor(blockIndex / blocksWide) * blockSize,
  };
}

function getPairDifference(data, width, startX, startY, applyChanges, targetDifference) {
  let coefficientA = 0;
  let coefficientB = 0;

  for (let y = 0; y < blockSize; y += 1) {
    for (let x = 0; x < blockSize; x += 1) {
      const pixelOffset = ((startY + y) * width + startX + x) * 4;
      const luminance = 0.299 * data[pixelOffset]
        + 0.587 * data[pixelOffset + 1]
        + 0.114 * data[pixelOffset + 2];
      const basisIndex = y * blockSize + x;
      coefficientA += luminance * basisA[basisIndex];
      coefficientB += luminance * basisB[basisIndex];
    }
  }

  const difference = coefficientA - coefficientB;
  if (!applyChanges) return difference;

  const adjustment = targetDifference - difference;
  const coefficientAdjustment = adjustment / 2;
  for (let y = 0; y < blockSize; y += 1) {
    for (let x = 0; x < blockSize; x += 1) {
      const pixelOffset = ((startY + y) * width + startX + x) * 4;
      const basisIndex = y * blockSize + x;
      const luminanceAdjustment = coefficientAdjustment * (basisA[basisIndex] - basisB[basisIndex]);
      for (let channel = 0; channel < 3; channel += 1) {
        data[pixelOffset + channel] = Math.max(
          0,
          Math.min(255, Math.round(data[pixelOffset + channel] + luminanceAdjustment)),
        );
      }
    }
  }

  return difference;
}

// ALUR 6D: Saat deteksi, baca beberapa salinan setiap bit dan ambil suara mayoritas.
function getBlockCount(image) {
  return Math.floor(image.width / blockSize) * Math.floor(image.height / blockSize);
}

function getBit(bytes, bitIndex) {
  return (bytes[Math.floor(bitIndex / 8)] >>> (7 - (bitIndex % 8))) & 1;
}

function readBits(image, bitCount, blocksWide) {
  const data = image.data;
  const bytes = new Uint8Array(Math.ceil(bitCount / 8));
  const agreements = new Float32Array(bitCount);
  for (let bitIndex = 0; bitIndex < bitCount; bitIndex += 1) {
    let votesForOne = 0;
    for (let copy = 0; copy < repetition; copy += 1) {
      const { startX, startY } = getBlockCoordinates(bitIndex * repetition + copy, blocksWide);
      if (getPairDifference(data, image.width, startX, startY, false) > 0) {
        votesForOne += 1;
      }
    }
    if (votesForOne >= Math.ceil(repetition / 2)) {
      bytes[Math.floor(bitIndex / 8)] |= 1 << (7 - (bitIndex % 8));
    }
    agreements[bitIndex] = Math.max(votesForOne, repetition - votesForOne) / repetition;
  }
  return { bytes, agreements };
}

function meanAgreement(agreements) {
  let total = 0;
  for (const value of agreements) total += value;
  return total / agreements.length;
}

// ALUR SISIP: Ubah koefisien pasangan DCT sesuai bit dan kekuatan, kemudian enkode ulang sebagai JPEG.
function embed(input, text, strength) {
  // input: byte JPEG; image: piksel hasil decode; frame: teks + header + CRC dalam bentuk byte.
  const image = decodeJpeg(input);
  const frame = makeFrame(text);
  const bitCount = frame.length * 8;
  const blocksWide = Math.floor(image.width / blockSize);
  if (getBlockCount(image) < bitCount * repetition) {
    throw new WatermarkError('Gambar terlalu kecil untuk teks ini. Pilih gambar lebih besar atau teks yang lebih singkat.', 422);
  }

  // margin mengatur jarak koefisien DCT untuk bit 0/1; makin besar strength, makin mudah dideteksi.
  const margin = 4 + Math.round((strength / 100) * 24);
  for (let bitIndex = 0; bitIndex < bitCount; bitIndex += 1) {
    const targetDifference = getBit(frame, bitIndex) ? margin : -margin;
    for (let copy = 0; copy < repetition; copy += 1) {
      const { startX, startY } = getBlockCoordinates(bitIndex * repetition + copy, blocksWide);
      const difference = getPairDifference(image.data, image.width, startX, startY, false);
      if ((targetDifference > 0 && difference >= margin)
        || (targetDifference < 0 && difference <= -margin)) {
        continue;
      }
      getPairDifference(image.data, image.width, startX, startY, true, targetDifference);
    }
  }

  return jpeg.encode(image, 92).data;
}

// ALUR DETEKSI: Baca header/payload dari koefisien DCT, cek CRC, lalu kembalikan teks dan keyakinan.
function extract(input) {
  // input JPEG diubah jadi piksel, lalu bit dibaca kembali menjadi header, payload, dan CRC.
  const image = decodeJpeg(input);
  const blocksWide = Math.floor(image.width / blockSize);
  const maximumBits = Math.floor(getBlockCount(image) / repetition);
  const headerBitCount = (magic.length + 2) * 8;
  if (maximumBits < headerBitCount) {
    return { detected: false };
  }
  const header = readBits(image, headerBitCount, blocksWide);

  if (header.bytes[0] !== magic[0] || header.bytes[1] !== magic[1]) {
    return { detected: false };
  }

  const payloadLength = (header.bytes[2] << 8) | header.bytes[3];
  if (payloadLength === 0 || payloadLength > maxMessageBytes) {
    return { detected: true, valid: false, confidence: meanAgreement(header.agreements) };
  }

  const frameLength = magic.length + 2 + payloadLength + 4;
  if (frameLength * 8 > maximumBits) {
    return { detected: true, valid: false, confidence: meanAgreement(header.agreements) };
  }

  const frame = readBits(image, frameLength * 8, blocksWide);
  const crcOffset = 4 + payloadLength;
  const expectedCrc = (
    (frame.bytes[crcOffset] * 0x1000000)
    + (frame.bytes[crcOffset + 1] << 16)
    + (frame.bytes[crcOffset + 2] << 8)
    + frame.bytes[crcOffset + 3]
  ) >>> 0;
  if (calculateCrc(frame.bytes.subarray(0, crcOffset)) !== expectedCrc) {
    return { detected: true, valid: false, confidence: meanAgreement(frame.agreements) };
  }

  try {
    // text adalah watermark hasil decode; confidence dihitung dari kesepakatan pembacaan bit berulang.
    const text = new TextDecoder('utf-8', { fatal: true }).decode(frame.bytes.subarray(4, crcOffset));
    return { detected: true, valid: true, text, confidence: meanAgreement(frame.agreements) };
  } catch {
    return { detected: true, valid: false, confidence: meanAgreement(frame.agreements) };
  }
}

// ALUR 6/8: Ekspor embed/extract agar watermark-worker.js, server.js, dan pengujian memakai logika yang sama.
module.exports = { WatermarkError, embed, extract };
