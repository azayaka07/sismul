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

const maxFileSize = 20 * 1024 * 1024;
const maxImagePixels = 25_000_000;
let selectedFile = null;
let previewUrl = null;
let resultUrl = null;
let currentMode = 'embed';
let isProcessing = false;
let toastTimeout;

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
    actionHint.textContent = 'Gambar sedang diproses oleh server lokal.';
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
  downloadLink.hidden = true;
  downloadLink.removeAttribute('href');
  resetDetectionResult();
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
  selectedFile = file;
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
  updateAction();
}

async function decodeImage(file) {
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

async function toJpeg(file) {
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

function runWatermarkWorker(mode, image, text, strength) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('/watermark-worker.js');
    const id = crypto.randomUUID();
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
    worker.postMessage({ id, mode, image, text, strength }, [image]);
  });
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
    return;
  }

  if (!result.valid) {
    resultPlaceholder.className = 'result-placeholder result-warning';
    icon.textContent = '!';
    message.textContent = 'Watermark terdeteksi, tetapi teksnya rusak atau tidak utuh.';
    resultPlaceholder.replaceChildren(icon, message);
    return;
  }

  resultPlaceholder.className = 'result-placeholder result-success';
  icon.textContent = '✓';
  message.textContent = 'Watermark ditemukan';
  const text = document.createElement('span');
  text.className = 'result-text';
  text.textContent = result.text;
  resultPlaceholder.replaceChildren(icon, message, text);
}

async function processImage(mode) {
  const jpegImage = await toJpeg(selectedFile);
  const image = await jpegImage.arrayBuffer();
  if (mode === 'extract') {
    const result = await runWatermarkWorker('extract', image);
    displayDetectionResult(result);
    return 'Deteksi selesai. Gambar tetap di perangkat Anda.';
  }

  const output = await runWatermarkWorker(
    'embed',
    image,
    watermarkInput.value.trim(),
    Number(strengthInput.value),
  );
  if (resultUrl) URL.revokeObjectURL(resultUrl);
  resultUrl = URL.createObjectURL(new Blob([output], { type: 'image/jpeg' }));
  const filename = selectedFile.name.replace(/\.[^.]+$/, '') || 'gambar';
  downloadLink.href = resultUrl;
  downloadLink.download = `${filename}-watermarked.jpg`;
  downloadLink.hidden = false;
  return 'Watermark berhasil disisipkan di perangkat. Unduh gambar JPEG hasilnya.';
}

imageInput.addEventListener('change', () => setSelectedFile(imageInput.files[0]));
document.querySelector('#remove-file').addEventListener('click', clearSelectedFile);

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
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Terjadi kesalahan saat memproses gambar.';
    showToast(message);
  } finally {
    isProcessing = false;
    updateAction();
    if (successMessage) actionHint.textContent = successMessage;
  }
});

apiStatus.classList.add('online');
apiStatusText.textContent = 'Proses di perangkat';

window.addEventListener('beforeunload', () => {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  if (resultUrl) URL.revokeObjectURL(resultUrl);
});

setMode(currentMode);
