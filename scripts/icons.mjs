// Membuat ikon PNG dari satu SVG. Perlu paket "sharp".
import sharp from 'sharp';
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="#0b6b52"/><path d="M42 28v72" stroke="#fff" stroke-width="17" stroke-linecap="round"/><path d="M92 30L58 64" stroke="#ffc14d" stroke-width="17" stroke-linecap="round"/><path d="M62 64l30 36" stroke="#fff" stroke-width="17" stroke-linecap="round"/></svg>`;
for (const s of [16, 48, 128]) await sharp(Buffer.from(svg), { density: 300 }).resize(s).png().toFile(`extension/icons/${s}.png`);
