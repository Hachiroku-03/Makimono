import sharp from 'sharp';
import { readFileSync, mkdirSync } from 'fs';

mkdirSync('assets', { recursive: true });
const icon = Buffer.from(readFileSync('assets/icon.svg'));
const fg = Buffer.from(readFileSync('assets/foreground.svg'));

const render = (svg, size) =>
  sharp(svg, { density: 300 })
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png();

const jobs = [
  [icon, 1024, 'assets/icon.png'],          // iOS/Android legacy icon
  [icon, 48,  'assets/favicon.png'],        // web
  [fg,   432, 'assets/adaptive-icon.png'],  // Android adaptive foreground (transparent)
  [fg,   1024,'assets/splash-icon.png'],    // splash mark (transparent, over bg color)
];

for (const [svg, size, out] of jobs) {
  await render(svg, size).toFile(out);
  console.log('wrote', out);
}