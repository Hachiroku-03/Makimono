const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

const T = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
const crc = (b) => { let c = -1; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
function png(w, h, fn) {
  const stride = w * 4 + 1; const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) { raw[y * stride] = 0; for (let x = 0; x < w; x++) { const [r, g, b, a] = fn(x, y); const o = y * stride + 1 + x * 4; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a; } }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const inRR = (x, y, cx, cy, w, h, r) => { const dx = Math.abs(x - cx) - (w / 2 - r), dy = Math.abs(y - cy) - (h / 2 - r); if (dx <= 0 || dy <= 0) return Math.abs(x - cx) <= w / 2 && Math.abs(y - cy) <= h / 2; return dx * dx + dy * dy <= r * r; };
const inC = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
const LAV = [180, 157, 249], BODY = [198, 142, 94], EAR = [169, 116, 74], SNOUT = [230, 187, 140], DARK = [43, 26, 16], NOST = [122, 79, 44];
function capy(x, y, S) {
  if (inC(x, y, S * 0.26, S * 0.26, S * 0.10)) return EAR;
  if (inC(x, y, S * 0.74, S * 0.26, S * 0.10)) return EAR;
  if (inRR(x, y, S * 0.5, S * 0.62, S * 0.72, S * 0.64, S * 0.28)) {
    if (inC(x, y, S * 0.38, S * 0.42, S * 0.045)) return DARK;
    if (inC(x, y, S * 0.62, S * 0.42, S * 0.045)) return DARK;
    if (inRR(x, y, S * 0.5, S * 0.66, S * 0.40, S * 0.24, S * 0.10)) {
      if (inC(x, y, S * 0.44, S * 0.66, S * 0.03)) return NOST;
      if (inC(x, y, S * 0.56, S * 0.66, S * 0.03)) return NOST;
      return SNOUT;
    }
    return BODY;
  }
  return null;
}
const out = path.join(__dirname, '..', 'assets');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'icon.png'), png(1024, 1024, (x, y) => {
  if (!inRR(x, y, 512, 512, 1024, 1024, 224)) return [0, 0, 0, 0];
  const c = capy(x, y, 1024); return c ? [...c, 255] : [...LAV, 255];
}));
fs.writeFileSync(path.join(out, 'adaptive-icon.png'), png(1024, 1024, (x, y) => {
  const S = 1024 / 0.66, o = (1024 - S) / 2; const c = capy(x - o, y - o, S); return c ? [...c, 255] : [0, 0, 0, 0];
}));
fs.writeFileSync(path.join(out, 'splash-icon.png'), png(512, 512, (x, y) => { const c = capy(x, y, 512); return c ? [...c, 255] : [0, 0, 0, 0]; }));
fs.writeFileSync(path.join(out, 'favicon.png'), png(48, 48, (x, y) => {
  if (!inRR(x, y, 24, 24, 48, 48, 11)) return [0, 0, 0, 0];
  const c = capy(x, y, 48); return c ? [...c, 255] : [...LAV, 255];
}));
console.log('Makimono assets written to assets/');