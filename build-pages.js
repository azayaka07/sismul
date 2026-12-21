// DEPLOY 1/3: Tentukan folder sumber dan folder keluaran dist.
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');

const root = __dirname;
const output = path.join(root, 'dist');

// DEPLOY 2/3: Salin UI, bundel watermark-worker.js beserta watermark.js dan buffer-shim.js ke dist.
async function build() {
  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });

  for (const file of ['index.html', 'style.css', 'app.js', 'analysis.js']) {
    fs.copyFileSync(path.join(root, file), path.join(output, file));
  }

  await esbuild.build({
    entryPoints: [path.join(root, 'watermark-worker.js')],
    bundle: true,
    platform: 'browser',
    format: 'iife',
    outfile: path.join(output, 'watermark-worker.js'),
    inject: [path.join(root, 'buffer-shim.js')],
    minify: true,
  });
}

// DEPLOY 3/3: Jalankan build sebelum server lokal atau deployment Pages.
build().catch((error) => {
  console.error('Gagal membuat build Cloudflare Pages:', error);
  process.exitCode = 1;
});
