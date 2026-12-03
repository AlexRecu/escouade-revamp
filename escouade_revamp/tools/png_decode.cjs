// Décode un PNG (sans dépendance) et affiche dimensions + couleurs uniques.
// Usage : node tools/png_decode.cjs <fichier.png>
const fs = require('fs');
const zlib = require('zlib');

function decodePng(buf) {
  // signature
  if (buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error('pas un PNG');
  let off = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  let idat = [];
  let plte = null;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.slice(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'PLTE') {
      plte = data;
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 3 ? 1 : 1;
  const bpp = channels; // bitDepth 8 supposé
  const stride = width * bpp;
  // reconstruction des filtres
  const out = Buffer.alloc(height * stride);
  let prev = Buffer.alloc(stride);
  let p = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[p++];
    const line = Buffer.alloc(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? line[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      let v = raw[p++];
      switch (filter) {
        case 0: break;
        case 1: v = (v + a) & 255; break;
        case 2: v = (v + b) & 255; break;
        case 3: v = (v + ((a + b) >> 1)) & 255; break;
        case 4: {
          const pp = a + b - c;
          const pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
          const pr = (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
          v = (v + pr) & 255;
          break;
        }
        default: throw new Error('filtre inconnu ' + filter);
      }
      line[x] = v;
    }
    line.copy(out, y * stride);
    prev = line;
  }
  return { width, height, bitDepth, colorType, channels, out, plte };
}

function hex(r, g, b, a) {
  const h = (n) => n.toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b) + (a !== undefined && a < 255 ? h(a) : '');
}

const file = process.argv[2];
const buf = fs.readFileSync(file);
const { width, height, colorType, channels, out, plte } = decodePng(buf);
console.log(`fichier: ${file}`);
console.log(`dimensions: ${width}x${height}, colorType=${colorType}, channels=${channels}`);

// couleurs uniques (RGBA)
const counts = new Map();
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const i = (y * width + x) * channels;
    let r, g, b, a;
    if (colorType === 6) { r = out[i]; g = out[i+1]; b = out[i+2]; a = out[i+3]; }
    else if (colorType === 2) { r = out[i]; g = out[i+1]; b = out[i+2]; a = 255; }
    else if (colorType === 4) { r = out[i]; g = out[i]; b = out[i]; a = out[i+1]; }
    else if (colorType === 3) { const idx = out[i]; r = plte[idx*3]; g = plte[idx*3+1]; b = plte[idx*3+2]; a = 255; }
    else { r = out[i]; g = out[i]; b = out[i]; a = 255; }
    const key = hex(r, g, b, a);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
}
const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
console.log(`couleurs uniques: ${sorted.length}`);
for (const [c, n] of sorted.slice(0, 40)) console.log(`  ${c}  x${n}`);
