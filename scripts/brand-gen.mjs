import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import { markSvg, lockupSvg } from "./brand.mjs";

const outRoot = "branding";
mkdirSync(`${outRoot}/svg`, { recursive: true });
mkdirSync(`${outRoot}/png`, { recursive: true });
mkdirSync(`${outRoot}/windows`, { recursive: true });
mkdirSync("src-tauri/icons", { recursive: true });
mkdirSync("src-tauri/installer", { recursive: true });
mkdirSync("public/brand", { recursive: true });
mkdirSync("src/assets", { recursive: true });

const mark = markSvg({});
// Square mark on a transparent background is needed for the icon set.
writeFileSync(`${outRoot}/svg/ideavault-mark.svg`, mark);
writeFileSync(`${outRoot}/svg/ideavault-wordmark-dark.svg`, lockupSvg("dark"));
writeFileSync(`${outRoot}/svg/ideavault-wordmark-light.svg`, lockupSvg("light"));
writeFileSync(`${outRoot}/svg/ideavault-mark-mono.svg`, markSvg({ mono: true }).replace('fill="none"', 'fill="none" style="color:#0F1530"'));
writeFileSync("public/brand/mark.svg", mark);
writeFileSync("src/assets/mark.svg", mark);

const render = async (svg, size, file) => {
  await sharp(Buffer.from(svg), { density: 384 })
    .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(file);
  return file;
};

const sizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024];
for (const s of sizes) {
  await render(mark, s, `${outRoot}/png/ideavault-${s}.png`);
  if ([16, 32, 48, 64, 128, 256].includes(s)) {
    await render(mark, s, `${outRoot}/windows/icon-${s}.png`);
  }
}
// Source icon for `tauri icon`
await render(mark, 1024, `${outRoot}/png/ideavault-1024.png`);
writeFileSync(`${outRoot}/png/ideavault-1024.png`, await sharp(`${outRoot}/png/ideavault-1024.png`).png().toBuffer());

// Wordmark lockups
for (const [theme, w] of [["dark", 1320], ["light", 1320]]) {
  await sharp(Buffer.from(lockupSvg(theme)), { density: 300 })
    .resize({ width: w })
    .png()
    .toFile(`${outRoot}/png/ideavault-wordmark-${theme}.png`);
}

// ---------------- NSIS installer art (BMP)
// Minimal, dependency-free 24-bit BMP writer.
function writeBmp(width, height, rgb) {
  const rowSize = Math.floor((24 * width + 31) / 32) * 4;
  const pixelArraySize = rowSize * height;
  const fileSize = 54 + pixelArraySize;
  const buf = Buffer.alloc(fileSize);
  buf.write("BM", 0);
  buf.writeUInt32LE(fileSize, 2);
  buf.writeUInt32LE(54, 10);
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(height, 22);
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(24, 28);
  buf.writeUInt32LE(pixelArraySize, 34);
  buf.writeInt32LE(2835, 38);
  buf.writeInt32LE(2835, 42);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const srcY = height - 1 - y;
      const i = (srcY * width + x) * rgb.channels;
      const o = 54 + y * rowSize + x * 3;
      buf[o] = rgb.data[i + 2];
      buf[o + 1] = rgb.data[i + 1];
      buf[o + 2] = rgb.data[i];
    }
  }
  return buf;
}

async function flat(width, height, { base, accentAngle }) {
  // Soft diagonal navy gradient matching the brand background.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1" gradientTransform="rotate(${accentAngle} .5 .5)">
        <stop stop-color="#1B2350"/><stop offset="0.55" stop-color="#141B3A"/><stop offset="1" stop-color="#0E1329"/>
      </linearGradient>
      <radialGradient id="glow" cx="0.18" cy="0.9" r="0.9">
        <stop stop-color="#4F6BFF" stop-opacity="0.30"/><stop offset="1" stop-color="#4F6BFF" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${width}" height="${height}" fill="url(#g)"/>
    <rect width="${width}" height="${height}" fill="url(#glow)"/>
  </svg>`;
  return sharp(Buffer.from(svg)).ensureAlpha().flatten({ background: base }).raw().toBuffer({ resolveWithObject: true });
}

// header 150x57, sidebar 164x314 (NSIS MUI2 defaults)
const hdr = await flat(150, 57, { base: "#141B3A" });
writeFileSync("src-tauri/installer/header.bmp", writeBmp(150, 57, { data: hdr.data, channels: hdr.info.channels }));

const sideBase = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="164" height="314"></svg>`))
  .flatten({ background: "#10152E" })
  .png()
  .toBuffer();
const sideImg = await flat(164, 314, { base: "#0E1329" });
const sidePng = await sharp(sideImg.data, { raw: { width: 164, height: 314, channels: sideImg.info.channels } })
  .composite([
    {
      input: await sharp(Buffer.from(markSvg({}))).resize(110, 110).png().toBuffer(),
      top: 60,
      left: 27,
    },
  ])
  .png()
  .toBuffer();
const sideRaw = await sharp(sidePng).removeAlpha().raw().toBuffer({ resolveWithObject: true });
writeFileSync("src-tauri/installer/sidebar.bmp", writeBmp(164, 314, { data: sideRaw.data, channels: sideRaw.info.channels }));
void sideBase;

// Windows .ico with every required size, built directly as a PNG-in-ICO container.
const icoSizes = [16, 32, 48, 64, 128, 256];
const pngs = [];
for (const s of icoSizes) {
  pngs.push({ size: s, data: await sharp(Buffer.from(mark)).resize(s, s).png().toBuffer() });
}
const headerSize = 6 + 16 * pngs.length;
let offset = headerSize;
const dir = Buffer.alloc(headerSize);
dir.writeUInt16LE(0, 0);
dir.writeUInt16LE(1, 2);
dir.writeUInt16LE(pngs.length, 4);
pngs.forEach((p, i) => {
  const b = 6 + i * 16;
  dir.writeUInt8(p.size >= 256 ? 0 : p.size, b);
  dir.writeUInt8(p.size >= 256 ? 0 : p.size, b + 1);
  dir.writeUInt8(0, b + 2);
  dir.writeUInt8(0, b + 3);
  dir.writeUInt16LE(1, b + 4);
  dir.writeUInt16LE(32, b + 6);
  dir.writeUInt32LE(p.data.length, b + 8);
  dir.writeUInt32LE(offset, b + 12);
  offset += p.data.length;
});
writeFileSync(`${outRoot}/windows/ideavault.ico`, Buffer.concat([dir, ...pngs.map((p) => p.data)]));

console.log("brand assets written");
