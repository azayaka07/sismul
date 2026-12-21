// ALUR 1/8: Hubungkan elemen UI dan simpan gambar, mode, serta hasil yang sedang aktif.
// Elemen DOM disimpan sebagai variabel agar fungsi di bawah bisa membaca input dan memperbarui tampilan.
const imageInput = document.querySelector('#image-input');
const dropzone = document.querySelector('#dropzone');
const fileCard = document.querySelector('#file-card');
const fileThumbnail = document.querySelector('#file-thumbnail');
const fileName = document.querySelector('#file-name');
const fileMeta = document.querySelector('#file-meta');
const watermarkInput = document.querySelector('#watermark-text');
const charCount = document.querySelector('#char-count');
const strengthInput = document.querySelector('#strength');
const strengthValue = document.querySelector('#strength-value');
const processButton = document.querySelector('#process-button');
const processLabel = document.querySelector('#process-label');
const actionHint = document.querySelector('#action-hint');
const downloadLink = document.querySelector('#download-link');
const resultPlaceholder = document.querySelector('#result-placeholder');
const toast = document.querySelector('#toast');
const tabs = [...document.querySelectorAll('.mode-tab')];
const embedPanel = document.querySelector('#embed-panel');
const extractPanel = document.querySelector('#extract-panel');
const settingsTitle = document.querySelector('#settings-title');
const settingsSubtitle = document.querySelector('#settings-subtitle');
const apiStatus = document.querySelector('#api-status');
const apiStatusText = document.querySelector('#api-status-text');

// Fitur A: panel bandingkan hasil
const comparePanel = document.querySelector('#compare-panel');
const compareTabSlide = document.querySelector('#compare-tab-slide');
const compareTabDiff = document.querySelector('#compare-tab-diff');
const compareSlideView = document.querySelector('#compare-slide-view');
const compareDiffView = document.querySelector('#compare-diff-view');
const compareSlider = document.querySelector('#compare-slider');
const compareImgOriginal = document.querySelector('#compare-img-original');
const compareImgResult = document.querySelector('#compare-img-result');
const compareSlideFrame = document.querySelector('.compare-slide-frame');
const metricPsnr = document.querySelector('#metric-psnr');
const metricChanged = document.querySelector('#metric-changed');
const compareNote = document.querySelector('#compare-note');
const diffCanvas = document.querySelector('#diff-canvas');
const diffControls = [...document.querySelectorAll('.diff-control')];

// Fitur B: sertifikat dan hash
const certActions = document.querySelector('#cert-actions');
const certButton = document.querySelector('#cert-button');
const certPanel = document.querySelector('#cert-panel');
const certHashValue = document.querySelector('#cert-hash-value');
const certCanvas = document.querySelector('#cert-canvas');
const certDownload = document.querySelector('#cert-download');
const copyCertHash = document.querySelector('#copy-cert-hash');

// Fitur B: hash berkas hasil sisipan
const resultHashArea = document.querySelector('#result-hash-area');
const resultHashValue = document.querySelector('#result-hash-value');
const copyResultHash = document.querySelector('#copy-result-hash');

// Batas untuk file unggahan/hasil konversi; ukuran dihitung dalam byte.
const maxFileSize = 20 * 1024 * 1024;
const maxImagePixels = 25_000_000;
// selectedFile adalah objek File asli dari input; previewUrl hanya URL sementara untuk pratinjau.
let selectedFile = null;
let previewUrl = null;
// resultUrl menunjuk ke Blob JPEG hasil sisip; Blob disimpan agar bisa dipakai lagi untuk perbandingan.
let resultUrl = null;
let resultBlob = null;
let certBlobUrl = null;
let currentMode = 'embed';
let isProcessing = false;
let toastTimeout;

// Data yang dipindahkan dari hasil deteksi valid ke proses pembuatan sertifikat.
let certText = '';
let certConfidence = 0;
let certFileName = '';
// Ukuran asli gambar, diisi setelah pratinjau gambar deteksi berhasil dimuat.
let certWidth = 0;
let certHeight = 0;

// ALUR 2/8: Terima pilihan gambar dari input/dropzone, validasi format dan ukuran, lalu simpan sebagai selectedFile.
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => toast.classList.remove('visible'), 4200);
}

function updateAction() {
  const hasText = watermarkInput.value.trim().length > 0;
  const ready = Boolean(selectedFile) && (currentMode === 'extract' || hasText);
  processButton.disabled = isProcessing || !ready;
  processButton.setAttribute('aria-busy', String(isProcessing));
  imageInput.disabled = isProcessing;
  document.querySelector('#remove-file').disabled = isProcessing;
  for (const tab of tabs) tab.disabled = isProcessing;
  processLabel.textContent = isProcessing
    ? 'Sedang memproses…'
    : currentMode === 'embed' ? 'Sisipkan watermark' : 'Deteksi watermark';

  if (isProcessing) {
    actionHint.textContent = 'Gambar sedang diproses di perangkat Anda.';
  } else if (!selectedFile) {
    actionHint.textContent = 'Pilih gambar untuk melanjutkan.';
  } else if (currentMode === 'embed' && !hasText) {
    actionHint.textContent = 'Isi teks watermark untuk melanjutkan.';
  } else {
    actionHint.textContent = 'Pemrosesan tetap di perangkat Anda.';
  }
}

function resetDetectionResult() {
  resultPlaceholder.className = 'result-placeholder';
  const icon = document.createElement('span');
  icon.className = 'result-placeholder-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = '⌕';
  const message = document.createElement('span');
  message.textContent = 'Hasil deteksi akan muncul di sini';
  resultPlaceholder.replaceChildren(icon, message);
}

function clearResult() {
  if (resultUrl) {
    URL.revokeObjectURL(resultUrl);
    resultUrl = null;
  }
  if (certBlobUrl) {
    URL.revokeObjectURL(certBlobUrl);
    certBlobUrl = null;
  }
  if (resultBlob) {
    resultBlob = null;
  }
  downloadLink.hidden = true;
  downloadLink.removeAttribute('href');
  resetDetectionResult();
  certActions.hidden = true;
  certPanel.hidden = true;
  certText = '';
  certConfidence = 0;
  certFileName = '';
  certWidth = 0;
  certHeight = 0;
  resultHashArea.hidden = true;
  resultHashValue.textContent = '';
  comparePanel.hidden = true;
  metricPsnr.textContent = '–';
  metricChanged.textContent = '–';
  compareNote.textContent = '';
  diffCanvas.getContext('2d').clearRect(0, 0, diffCanvas.width, diffCanvas.height);
}

function clearSelectedFile() {
  selectedFile = null;
  imageInput.value = '';
  dropzone.hidden = false;
  fileCard.hidden = true;
  fileThumbnail.replaceChildren();
  fileName.textContent = '';
  fileMeta.textContent = '';
  clearResult();
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }
  updateAction();
}

function setSelectedFile(file) {
  if (!file) return;

  // file adalah objek File dari input/dropzone; validasi type dan size terjadi sebelum disimpan.

  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    clearSelectedFile();
    showToast('Format file tidak didukung. Pilih gambar JPEG, PNG, atau WEBP.');
    return;
  }

  if (file.size > maxFileSize) {
    clearSelectedFile();
    showToast('Ukuran gambar melebihi batas 20 MB.');
    return;
  }

  if (previewUrl) URL.revokeObjectURL(previewUrl);
  clearResult();
  selectedFile = file; // File asli tetap disimpan; konversi JPEG baru dilakukan saat tombol proses ditekan.
  previewUrl = URL.createObjectURL(file);

  const image = document.createElement('img');
  image.src = previewUrl;
  image.alt = '';
  fileThumbnail.replaceChildren(image);
  fileName.textContent = file.name;
  fileMeta.textContent = `${(file.size / (1024 * 1024)).toFixed(2)} MB · ${file.type.split('/')[1].toUpperCase()}`;
  dropzone.hidden = true;
  fileCard.hidden = false;
  updateAction();
}

function setMode(mode) {
  if (mode !== currentMode) clearSelectedFile();
  currentMode = mode;
  const isEmbed = mode === 'embed';

  for (const tab of tabs) {
    const active = tab.dataset.mode === mode;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  }

  embedPanel.hidden = !isEmbed;
  extractPanel.hidden = isEmbed;
  settingsTitle.textContent = isEmbed ? 'Atur watermark' : 'Deteksi watermark';
  settingsSubtitle.textContent = isEmbed
    ? 'Tentukan identitas yang ingin disisipkan.'
    : 'Pilih gambar yang ingin diperiksa.';
  processLabel.textContent = isEmbed ? 'Sisipkan watermark' : 'Deteksi watermark';
  downloadLink.hidden = isEmbed || !resultUrl;
  comparePanel.hidden = true;
  updateAction();
}

// ALUR 3/8: Decode gambar pilihan, gambar ulang di canvas, lalu ekspor JPEG kualitas 96 sebelum dikirim ke worker.
// ALUR 3A: Baca berkas browser sebagai ImageBitmap; pakai elemen Image sebagai cadangan.
async function decodeImage(file) {
  // file masuk sebagai objek File; hasilnya ImageBitmap atau Image untuk dibaca canvas.
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      // Some mobile browsers can display an image but fail to decode it as an ImageBitmap.
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error(
        'Browser tidak dapat membaca gambar. Coba simpan ulang sebagai JPEG standar lalu unggah lagi.',
      ));
      image.src = objectUrl;
    });
    return image;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

// ALUR 3B: Batasi resolusi, konversi JPEG/PNG/WEBP ke JPEG, dan periksa ukuran hasil konversi.
async function toJpeg(file) {
  // image adalah hasil decode; width/height dipakai untuk batas piksel dan ukuran canvas.
  const image = await decodeImage(file);
  const width = image.width || image.naturalWidth;
  const height = image.height || image.naturalHeight;
  const closeImage = () => {
    if (typeof image.close === 'function') image.close();
  };

  if (width * height > maxImagePixels) {
    closeImage();
    throw new Error('Resolusi gambar melebihi batas 25 megapiksel untuk pemrosesan di perangkat.');
  }

  // canvas menampung piksel hasil decode. blob adalah JPEG terkompresi yang diteruskan ke worker.
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    closeImage();
    throw new Error('Browser tidak dapat menyiapkan gambar untuk diproses.');
  }
  try {
    context.drawImage(image, 0, 0);
  } finally {
    closeImage();
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      canvas.width = 0;
      canvas.height = 0;
      if (!blob) {
        reject(new Error('Gambar tidak dapat dikonversi ke format JPEG.'));
        return;
      }
      if (blob.size > maxFileSize) {
        reject(new Error('Ukuran gambar setelah konversi melebihi batas 20 MB.'));
        return;
      }
      resolve(blob);
    }, 'image/jpeg', 0.96);
  });
}

// ALUR 4/8: Kirim buffer JPEG dan parameter ke watermark-worker.js, lalu tunggu balasan worker.
function runWatermarkWorker(mode, image, text, strength) {
  // mode: 'embed'/'extract'; image: ArrayBuffer JPEG; text/strength dipakai saat sisip.
  return new Promise((resolve, reject) => {
    const worker = new Worker('/watermark-worker.js');
    const id = crypto.randomUUID(); // ID mencocokkan balasan worker dengan permintaan ini.
    worker.addEventListener('message', ({ data }) => {
      if (data.id !== id) return;
      worker.terminate();
      if (data.error) {
        reject(new Error(data.error));
        return;
      }
      resolve(data.result);
    });
    worker.addEventListener('error', (event) => {
      worker.terminate();
      reject(new Error(event.message || 'Pemrosesan gambar gagal di perangkat ini.'));
    });
    // ArrayBuffer dipindahkan ke worker agar tidak perlu disalin di memori.
    worker.postMessage({ id, mode, image, text, strength }, [image]);
  });
}

// ALUR 7B: Ubah jawaban deteksi dari worker menjadi status/teks/keyakinan pada UI.
function confidenceTier(confidence) {
  const pct = Math.round((confidence ?? 0) * 100);
  return pct >= 90 ? 'Tinggi' : pct >= 70 ? 'Sedang' : 'Rendah';
}

function buildConfidenceBlock(confidence) {
  const pct = Math.round((confidence ?? 0) * 100);
  const tier = confidenceTier(confidence);
  const wrapper = document.createElement('div');
  wrapper.className = 'result-confidence';

  const label = document.createElement('span');
  label.className = 'result-confidence-label';
  label.textContent = 'Keyakinan: ';
  const value = document.createElement('span');
  value.className = 'result-confidence-value';
  value.textContent = `${pct}%`;
  label.appendChild(value);

  const track = document.createElement('div');
  track.className = 'result-confidence-track';
  const fill = document.createElement('span');
  fill.className = 'result-confidence-fill';
  fill.style.width = `${pct}%`;
  track.appendChild(fill);

  const tierEl = document.createElement('span');
  tierEl.className = 'result-confidence-tier';
  tierEl.textContent = `Tingkat keyakinan: ${tier}`;

  wrapper.append(label, track, tierEl);
  return wrapper;
}

function displayDetectionResult(result) {
  const icon = document.createElement('span');
  icon.className = 'result-placeholder-icon';
  icon.setAttribute('aria-hidden', 'true');
  const message = document.createElement('p');
  message.className = 'result-message';

  if (!result.detected) {
    resultPlaceholder.className = 'result-placeholder result-empty';
    icon.textContent = '–';
    message.textContent = 'Watermark tidak ditemukan.';
    resultPlaceholder.replaceChildren(icon, message);
    certActions.hidden = true;
    certPanel.hidden = true;
    return;
  }

  if (!result.valid) {
    resultPlaceholder.className = 'result-placeholder result-warning';
    icon.textContent = '!';
    message.textContent = 'Watermark terdeteksi, tetapi teksnya rusak atau tidak utuh.';
    const hint = document.createElement('span');
    hint.className = 'result-hint';
    hint.textContent = 'Gambar mungkin telah dikompres, diubah ukurannya, atau dicrop setelah watermark disisipkan.';
    resultPlaceholder.replaceChildren(icon, message, hint, buildConfidenceBlock(result.confidence));
    certActions.hidden = true;
    certPanel.hidden = true;
    return;
  }

  resultPlaceholder.className = 'result-placeholder result-success';
  icon.textContent = '✓';
  message.textContent = 'Watermark ditemukan';
  const text = document.createElement('span');
  text.className = 'result-text';
  text.textContent = result.text;
  resultPlaceholder.replaceChildren(icon, message, text, buildConfidenceBlock(result.confidence));

  certText = result.text;
  certConfidence = Number.isFinite(result.confidence) ? result.confidence : 0;
  certActions.hidden = false;
  certPanel.hidden = true;
}

// ALUR 3–4/8: processImage mengonversi berkas ke JPEG lalu mengirimkannya ke worker untuk sisip/deteksi.
async function hashBytes(bytes) {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto tidak tersedia pada koneksi ini.');
  }
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Analysis.toHex(hash);
}

async function processImage(mode) {
  // ALUR DETEKSI: worker mengembalikan hasil; displayDetectionResult menampilkannya.
  const jpegImage = await toJpeg(selectedFile);
  // jpegImage adalah Blob JPEG; image adalah ArrayBuffer byte JPEG yang dikirim ke worker.
  const image = await jpegImage.arrayBuffer();
  if (mode === 'extract') {
    // result berisi objek deteksi: detected, valid, text, dan confidence.
    const result = await runWatermarkWorker('extract', image);
    displayDetectionResult(result);
    return 'Deteksi selesai. Gambar tetap di perangkat Anda.';
  }

  // ALUR SISIP: worker mengembalikan byte JPEG ber-watermark setelah menerima JPEG, teks, dan kekuatan.
  // output adalah ArrayBuffer JPEG baru setelah watermark disisipkan.
  const output = await runWatermarkWorker(
    'embed',
    image,
    watermarkInput.value.trim(),
    Number(strengthInput.value),
  );
  if (resultUrl) URL.revokeObjectURL(resultUrl);
  // Bungkus byte output menjadi Blob agar bisa ditampilkan, dibandingkan, dan diunduh.
  resultBlob = new Blob([output], { type: 'image/jpeg' });
  resultUrl = URL.createObjectURL(resultBlob);
  const filename = selectedFile.name.replace(/\.[^.]+$/, '') || 'gambar';
  downloadLink.href = resultUrl;
  downloadLink.download = `${filename}-watermarked.jpg`;
  downloadLink.hidden = false;

  let hashText = '';
  try {
    hashText = await hashBytes(output);
    resultHashValue.textContent = hashText;
    resultHashArea.hidden = false;
  } catch (error) {
    resultHashArea.hidden = true;
    showToast('Gagal menghitung hash berkas hasil: ' + error.message);
  }

  certFileName = selectedFile.name;
  return 'Watermark berhasil disisipkan di perangkat. Unduh gambar JPEG hasilnya.';
}

// ALUR 8/8: Siapkan tautan unduhan dan hash hasil; perbandingan memakai Analysis dari analysis.js.
function previewDimensions(width, height, maxSide = 1600) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

async function imageLoaded(img) {
  if (img.complete && img.naturalWidth) return;
  if (img.complete && !img.naturalWidth) {
    throw new Error('Gambar gagal dimuat.');
  }
  await new Promise((resolve, reject) => {
    if (img.complete && img.naturalWidth) { resolve(); return; }
    img.onload = resolve;
    img.onerror = () => reject(new Error('Gambar gagal dimuat.'));
  });
}

async function openCompare() {
  if (!selectedFile || !resultBlob) return;
  comparePanel.hidden = false;
  compareTabSlide.classList.add('active');
  compareTabDiff.classList.remove('active');
  compareTabSlide.setAttribute('aria-selected', 'true');
  compareTabDiff.setAttribute('aria-selected', 'false');
  compareSlideView.hidden = false;
  compareDiffView.hidden = true;
  metricPsnr.textContent = '–';
  metricChanged.textContent = '–';
  compareNote.textContent = '';

  compareImgOriginal.src = previewUrl;
  compareImgResult.src = resultUrl;
  try {
    await Promise.all([imageLoaded(compareImgOriginal), imageLoaded(compareImgResult)]);
  } catch {
    compareNote.textContent = 'Gambar tidak dapat ditampilkan untuk perbandingan.';
    return;
  }

  const ow = compareImgOriginal.naturalWidth || 800;
  const oh = compareImgOriginal.naturalHeight || 600;
  const { width, height } = previewDimensions(ow, oh);
  const maxFrameW = window.innerWidth - 32;
  const frameW = Math.min(width, maxFrameW);
  compareSlideFrame.style.width = `${frameW}px`;
  compareImgOriginal.style.width = '100%';
  compareImgOriginal.style.height = '100%';
  compareImgResult.style.width = '50%';
  compareImgResult.style.height = '100%';

  try {
    const bmpA = await createImageBitmap(selectedFile);
    const bmpB = await createImageBitmap(resultBlob);
    const metrics = await computeCompareMetrics(bmpA, bmpB);
    bmpA.close();
    bmpB.close();
    metricPsnr.textContent = metrics.psnr.equal
      ? 'Tidak ada perbedaan'
      : metrics.psnr.psnr.toFixed(2);
    metricChanged.textContent = `${metrics.percent.toFixed(2)}%`;
    compareNote.textContent = metrics.psnr.equal
      ? 'Gambar asli dan hasil identik.'
      : metrics.psnr.psnr >= 35
        ? 'Di atas 35 dB perbedaan biasanya tidak terlihat oleh mata.'
        : 'Perbedaan dapat terlihat tergantung kekuatan watermark.';
  } catch (error) {
    compareNote.textContent = 'Metrik tidak dapat dihitung: ' + error.message;
  }

  resetDiffPreview();
}

async function computeCompareMetrics(bmpA, bmpB) {
  const width = bmpA.width;
  const height = bmpA.height;
  const stripCanvas = document.createElement('canvas');
  const ctx = stripCanvas.getContext('2d');
  const psnr = Analysis.createPsnrAccumulator();
  let changed = 0;
  let total = 0;
  stripCanvas.width = width;
  let stripHeight = Math.min(256, height);
  stripCanvas.height = stripHeight;

  for (let y = 0; y < height; y += 256) {
    const h = Math.min(256, height - y);
    stripCanvas.height = h;
    ctx.drawImage(bmpA, 0, y, width, h, 0, 0, width, h);
    const dataA = ctx.getImageData(0, 0, width, h).data;
    ctx.drawImage(bmpB, 0, y, width, h, 0, 0, width, h);
    const dataB = ctx.getImageData(0, 0, width, h).data;
    psnr.add(dataA, dataB);
    const counted = Analysis.countChangedPixels(dataA, dataB);
    changed += counted.count;
    total += counted.total;
    if ((y / 256) % 4 === 0) {
      await 0;
    }
  }

  return {
    psnr: psnr.result(),
    changed,
    total,
    percent: total > 0 ? (changed / total) * 100 : 0,
  };
}

function resetDiffPreview() {
  const ctx = diffCanvas.getContext('2d');
  ctx.clearRect(0, 0, diffCanvas.width, diffCanvas.height);
  diffControls.forEach((c) => {
    c.classList.toggle('active', c.dataset.gain === '10' || c.dataset.scale === 'gray');
  });
}

async function drawDiffPreview() {
  if (!selectedFile || !resultBlob) return;
  compareImgOriginal.src = previewUrl;
  compareImgResult.src = resultUrl;
  try {
    await Promise.all([imageLoaded(compareImgOriginal), imageLoaded(compareImgResult)]);
  } catch {
    return;
  }

  const ow = compareImgOriginal.naturalWidth || 800;
  const oh = compareImgOriginal.naturalHeight || 600;
  const { width, height } = previewDimensions(ow, oh);
  // Fit both axes with one scale so the canvas keeps the image aspect ratio.
  const maxCW = Math.max(1, window.innerWidth - 32);
  const maxCH = Math.max(1, window.innerHeight - 320);
  const scale = Math.min(1, maxCW / width, maxCH / height);
  const cw = Math.max(1, Math.round(width * scale));
  const ch = Math.max(1, Math.round(height * scale));
  diffCanvas.width = cw;
  diffCanvas.height = ch;
  const ctx = diffCanvas.getContext('2d');
  ctx.drawImage(compareImgOriginal, 0, 0, cw, ch);
  const dataA = ctx.getImageData(0, 0, cw, ch).data;
  ctx.drawImage(compareImgResult, 0, 0, cw, ch);
  const dataB = ctx.getImageData(0, 0, cw, ch).data;

  const activeGain = diffControls.find((c) => c.dataset.gain && c.classList.contains('active'));
  const activeScale = diffControls.find((c) => c.dataset.scale && c.classList.contains('active'));
  const gain = Number(activeGain ? activeGain.dataset.gain : 10);
  const mode = activeScale ? activeScale.dataset.scale : 'grayscale';

  const diff = Analysis.buildDiffMap(dataA, dataB, gain, mode);
  const imageData = ctx.createImageData(cw, ch);
  imageData.data.set(diff);
  ctx.putImageData(imageData, 0, 0);
}

// ALUR SERTIFIKAT: Dari deteksi valid, susun data/hash lalu gambar sertifikat dan hasilkan PDF di browser.
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast('Hash disalin ke papan klip.');
  } catch {
    showToast('Gagal menyalin hash.');
  }
}

function certDateTime() {
  const now = new Date();
  return `${now.toLocaleString('id-ID')} (${now.toISOString()})`;
}

async function createCertificate() {
  if (!selectedFile || !certText) return;
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    showToast('Web Crypto tidak tersedia pada koneksi ini.');
    return;
  }
  try {
    // Hash dihitung dari file asli yang dipilih, bukan dari JPEG hasil konversi worker.
    const hash = Analysis.toHex(
      await crypto.subtle.digest('SHA-256', await selectedFile.arrayBuffer()),
    );
    certHashValue.textContent = hash;
    // data berisi ukuran halaman dan daftar teks/posisi untuk digambar di canvas.
    const data = Analysis.buildCertificateData({
      text: certText,
      confidence: certConfidence,
      fileName: certFileName,
      width: certWidth,
      height: certHeight,
      hash,
      dateTime: certDateTime(),
    });
    drawCertificate(data);
    certPanel.hidden = false;
    certDownload.hidden = false;
  } catch (error) {
    showToast('Gagal membuat sertifikat: ' + error.message);
  }
}

function drawCertificate(data) {
  // data.lines adalah konten sertifikat; canvas dirender ke JPEG lalu dibungkus menjadi PDF.
  const ctx = certCanvas.getContext('2d');
  certCanvas.width = data.width;
  certCanvas.height = data.height;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, data.width, data.height);
  ctx.textBaseline = 'middle';

  for (const line of data.lines) {
    ctx.font = `${line.bold ? 700 : 400} ${line.size}px ${line.mono ? 'monospace' : 'system-ui, Segoe UI, Arial, sans-serif'}`;
    ctx.fillStyle = line.fill || '#18251f';
    ctx.textAlign = line.align || 'left';
    ctx.fillText(line.text, line.x, line.y);
  }

  if (certBlobUrl) {
    URL.revokeObjectURL(certBlobUrl);
    certBlobUrl = null;
  }
  certCanvas.toBlob((blob) => {
    if (!blob) {
      showToast('Gagal menyiapkan berkas PDF sertifikat.');
      return;
    }
    blob.arrayBuffer().then((jpegBuffer) => {
      const pdfBlob = createCertificatePdf(new Uint8Array(jpegBuffer), data.width, data.height);
      if (certBlobUrl) URL.revokeObjectURL(certBlobUrl);
      certBlobUrl = URL.createObjectURL(pdfBlob);
      certDownload.href = certBlobUrl;
      certDownload.download = `sertifikat-${certFileName.replace(/\.[^.]+$/, '') || 'gambar'}.pdf`;
      certDownload.hidden = false;
    }).catch((error) => showToast('Gagal menyiapkan PDF: ' + error.message));
  }, 'image/jpeg', 0.94);
}

function createCertificatePdf(jpegBytes, imageWidth, imageHeight) {
  const encoder = new TextEncoder();
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const scale = Math.min((pageWidth - 56) / imageWidth, (pageHeight - 56) / imageHeight);
  const drawWidth = imageWidth * scale;
  const drawHeight = imageHeight * scale;
  const x = (pageWidth - drawWidth) / 2;
  const y = (pageHeight - drawHeight) / 2;
  const content = encoder.encode(`q ${drawWidth.toFixed(2)} 0 0 ${drawHeight.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im0 Do Q`);
  const objects = [
    encoder.encode('<< /Type /Catalog /Pages 2 0 R >>'),
    encoder.encode('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    encoder.encode(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`),
    [encoder.encode(`<< /Type /XObject /Subtype /Image /Width ${imageWidth} /Height ${imageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`), jpegBytes, encoder.encode('\nendstream')],
    [encoder.encode(`<< /Length ${content.length} >>\nstream\n`), content, encoder.encode('\nendstream')],
  ];
  const chunks = [encoder.encode('%PDF-1.4\n')];
  const offsets = [0];
  let byteLength = chunks[0].length;
  objects.forEach((object, index) => {
    offsets.push(byteLength);
    const parts = Array.isArray(object) ? object : [object];
    const start = encoder.encode(`${index + 1} 0 obj\n`);
    const end = encoder.encode('\nendobj\n');
    chunks.push(start, ...parts, end);
    byteLength += start.length + parts.reduce((total, part) => total + part.length, 0) + end.length;
  });
  const xrefOffset = byteLength;
  const xref = [`xref\n0 ${offsets.length}\n`, '0000000000 65535 f \n'];
  for (let i = 1; i < offsets.length; i++) xref.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  xref.push(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  chunks.push(encoder.encode(xref.join('')));
  return new Blob(chunks, { type: 'application/pdf' });
}

imageInput.addEventListener('change', () => setSelectedFile(imageInput.files[0]));
document.querySelector('#remove-file').addEventListener('click', clearSelectedFile);

// ALUR 2–8: Event UI memulai proses, memperbarui pengaturan, menyalin hash, dan mengunduh hasil.
watermarkInput.addEventListener('input', () => {
  charCount.textContent = `${watermarkInput.value.length}/64`;
  updateAction();
});

strengthInput.addEventListener('input', () => {
  const value = Number(strengthInput.value);
  strengthValue.textContent = `${value}%`;
  strengthInput.style.background = `linear-gradient(to right, #31885f 0%, #31885f ${value}%, #e8ece8 ${value}%, #e8ece8 100%)`;
});

for (const tab of tabs) {
  tab.addEventListener('click', () => setMode(tab.dataset.mode));
}

dropzone.addEventListener('dragover', (event) => {
  event.preventDefault();
  dropzone.classList.add('drag-over');
});

dropzone.addEventListener('dragleave', (event) => {
  if (!dropzone.contains(event.relatedTarget)) dropzone.classList.remove('drag-over');
});

dropzone.addEventListener('drop', (event) => {
  event.preventDefault();
  dropzone.classList.remove('drag-over');
  setSelectedFile(event.dataTransfer.files[0]);
});

dropzone.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    imageInput.click();
  }
});

for (const [index, tab] of tabs.entries()) {
  tab.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    const nextTab = tabs[(index + direction + tabs.length) % tabs.length];
    setMode(nextTab.dataset.mode);
    nextTab.focus();
  });
}

processButton.addEventListener('click', async () => {
  if (!selectedFile || isProcessing) return;
  isProcessing = true;
  updateAction();

  let successMessage;
  try {
    successMessage = await processImage(currentMode);
    if (currentMode === 'embed') {
      certWidth = 0;
      certHeight = 0;
      const img = new Image();
      img.src = resultUrl;
      try {
        await imageLoaded(img);
        certWidth = img.naturalWidth || 800;
        certHeight = img.naturalHeight || 600;
      } catch {
        certWidth = 800;
        certHeight = 600;
      }
      try {
        await openCompare();
      } catch {
        showToast('Panel perbandingan tidak dapat ditampilkan.');
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Terjadi kesalahan saat memproses gambar.';
    showToast(message);
  } finally {
    isProcessing = false;
    updateAction();
    if (successMessage) actionHint.textContent = successMessage;
  }
});

certButton.addEventListener('click', () => {
  createCertificate();
});

copyCertHash.addEventListener('click', () => {
  copyText(certHashValue.textContent);
});

copyResultHash.addEventListener('click', () => {
  copyText(resultHashValue.textContent);
});

certDownload.addEventListener('click', () => {
  if (!certDownload.href) return;
  const link = document.createElement('a');
  link.href = certDownload.href;
  link.download = certDownload.download;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
});

compareTabSlide.addEventListener('click', () => {
  compareTabSlide.classList.add('active');
  compareTabDiff.classList.remove('active');
  compareTabSlide.setAttribute('aria-selected', 'true');
  compareTabDiff.setAttribute('aria-selected', 'false');
  compareSlideView.hidden = false;
  compareDiffView.hidden = true;
  compareSlider.dispatchEvent(new Event('input'));
});

compareTabDiff.addEventListener('click', () => {
  compareTabDiff.classList.add('active');
  compareTabSlide.classList.remove('active');
  compareTabDiff.setAttribute('aria-selected', 'true');
  compareTabSlide.setAttribute('aria-selected', 'false');
  compareSlideView.hidden = true;
  compareDiffView.hidden = false;
  drawDiffPreview();
});

compareSlider.addEventListener('input', () => {
  compareImgResult.style.width = `${compareSlider.value}%`;
});

diffControls.forEach((control) => {
  control.addEventListener('click', () => {
    if (control.classList.contains('active')) return;
    diffControls.forEach((c) => c.classList.remove('active'));
    control.classList.add('active');
    drawDiffPreview();
  });
});

apiStatus.classList.add('online');
apiStatusText.textContent = 'Proses di perangkat';

window.addEventListener('beforeunload', () => {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  if (resultUrl) URL.revokeObjectURL(resultUrl);
  if (certBlobUrl) URL.revokeObjectURL(certBlobUrl);
});

setMode(currentMode);
