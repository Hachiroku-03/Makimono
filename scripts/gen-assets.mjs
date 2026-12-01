import sharp from 'sharp';
import { readFileSync, mkdirSync } from 'fs';

mkdirSync('assets', { recursive: true });
const logo = Buffer.from(readFileSync('assets/logo.png'));

const out = (size) => sharp(logo).resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png();

// legacy launcher + web favicon + splash (full art)
await out(1024).toFile('assets/icon.png');
await out(48).toFile('assets/favicon.png');
await out(1024).toFile('assets/splash-icon.png');

// adaptive foreground: subject shrunk into the 66% safe zone, centered on transparent 432
const fg = await sharp(logo).resize(300, 300, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
await sharp({ create: { width: 432, height: 432, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: fg, gravity: 'center' }]).png().toFile('assets/adaptive-icon.png');

console.log('wrote icon / favicon / splash-icon / adaptive-icon from assets/logo.png');