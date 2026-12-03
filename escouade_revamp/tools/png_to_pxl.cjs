// Convertit un PNG 32×32 en run-length horizontal pour pxl() :
//   [x, y, largeur, '#rrggbb']  (pixels transparents ignorés)
// Usage : node tools/png_to_pxl.cjs <fichier.png>
const fs = require('fs');
const zlib = require('zlib');

function decodePng(buf) {
  if (buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error('pas un PNG');
  let off = 8, width = 0, height = 0, colorType = 0;
  let idat = [], plte = null;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.slice(off + 8, off + 8 + len);
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); colorType = data[9]; }
    else if (type === 'PLTE') plte = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : 1;
  const stride = width * channels;
  const out = Buffer.alloc(height * stride);
  let prev = Buffer.alloc(stride);
  let p = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[p++];
    const line = Buffer.alloc(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? line[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let v = raw[p++];
      if (filter === 1) v = (v + a) & 255;
      else if (filter === 2) v = (v + b) & 255;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const pp = a + b - c;
        const pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
        const pr = (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
        v = (v + pr) & 255;
      }
      line[x] = v;
    }
    line.copy(out, y * stride);
    prev = line;
  }
  return { width, height, colorType, channels, out };
}

const h = (n) => n.toString(16).padStart(2, '0');

const file = process.argv[2];
const { width, height, colorType, channels, out } = decodePng(fs.readFileSync(file));

// pixels [r,g,b,a]
const px = (x, y) => {
  const i = (y * width + x) * channels;
  if (colorType === 6) return [out[i], out[i+1], out[i+2], out[i+3]];
  if (colorType === 2) return [out[i], out[i+1], out[i+2], 255];
  if (colorType === 4) return [out[i], out[i], out[i], out[i+1]];
  if (colorType === 3) { const idx = out[i]; return [out[idx*3], out[idx*3+1], out[idx*3+2], 255]; }
  return [out[i], out[i], out[i], 255];
};

const runs = [];
for (let y = 0; y < height; y++) {
  let x = 0;
  while (x < width) {
    const [r, g, b, a] = px(x, y);
    if (a < 128) { x++; continue; } // transparent
    let w = 1;
    while (x + w < width) {
      const [r2, g2, b2, a2] = px(x + w, y);
      if (a2 < 128 || r2 !== r || g2 !== g || b2 !== b) break;
      w++;
    }
    runs.push([x, y, w, '#' + h(r) + h(g) + h(b)]);
    x += w;
  }
}

// formatage : 4 runs par ligne
const lines = [];
for (let i = 0; i < runs.length; i += 4) {
  const chunk = runs.slice(i, i + 4)
    .map(r => `[${r[0]}, ${r[1]}, ${r[2]}, '${r[3]}']`)
    .join(', ');
  lines.push('        ' + chunk + (i + 4 < runs.length ? ',' : ''));
}
console.log('pxl(ctx, [');
console.log(lines.join('\n'));
console.log('      ]);');
