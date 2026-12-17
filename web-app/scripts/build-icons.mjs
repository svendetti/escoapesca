// Run with Node after editing assets/logo-mark.svg, wordmark.svg or favicon.svg.
// sharp is available through Next.js. The favicon is drawn separately for 16px.
import { readFile, writeFile, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const file = (name) => fileURLToPath(new URL("../../" + name, import.meta.url));
const mark = await readFile(file("assets/logo-mark.svg"), "utf8");
const app = "web-app/public/";
for (const name of ["logo-escoapesca.svg", "web-app/src/assets/logo-escoapesca.svg", app + "logo-escoapesca.svg"]) {
  await writeFile(file(name), mark);
}
await copyFile(file("assets/favicon.svg"), file(app + "favicon.svg"));
// Android uses the alpha channel of the small notification icon.
const badge = (await readFile(file("assets/favicon.svg"), "utf8"))
  .replace(/<rect[^>]*\/>/, "").replace(/fill="#[0-9a-f]{6}"/gi, 'fill="#ffffff"');
await sharp(Buffer.from(badge), { density: 216 }).resize(96).png().toFile(file(app + "notification-badge.png"));

// Assemble the horizontal logo from the two editable SVGs, keeping the lettering font-free.
const wordmark = await readFile(file("assets/wordmark.svg"), "utf8");
const artwork = (svg) => svg.slice(svg.indexOf("<defs>"), svg.lastIndexOf("</svg>")).trim();
const horizontal = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 164" role="img" aria-labelledby="name">
  <title id="name">EscoAPesca</title>
  <g transform="scale(1.28125)">
    ${artwork(mark)}
  </g>
  <g transform="translate(184 40)">
    ${artwork(wordmark)}
  </g>
</svg>
`;
const dayColors = {
  "#F6FAFF": "#092333",
  "#57FFE1": "#00867C",
  "#08DCE6": "#005C69",
  "#00F1E8": "#00A59C",
  "#00B7FF": "#0070B8",
  "#FFCA19": "#EC7900",
  "#FF790D": "#BD3900",
};
const daylight = horizontal.replace(/#[A-F0-9]{6}/g, (hex) => dayColors[hex] ?? hex);
await writeFile(file("assets/escoapesca.svg"), horizontal);
await writeFile(file(app + "escoapesca.svg"), horizontal);
await writeFile(file(app + "escoapesca-light.svg"), daylight);

// Keep both the mark and the name inside the central square for compact link previews.
const contours = Array.from({ length: 10 }, (_, n) =>
  `<path transform="translate(0 ${n * 25})" d="M-50 150C140 135 205 405 420 340S740 100 870 185S1060 310 1250 50"/>`
).join("");
const preview = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <defs>
    <radialGradient id="depth">
      <stop stop-color="#103a48"/><stop offset="1" stop-color="#06121c"/>
    </radialGradient>
    <linearGradient id="fade">
      <stop stop-color="#24eddb" stop-opacity=".28"/>
      <stop offset=".28" stop-color="#24eddb" stop-opacity="0"/>
      <stop offset=".72" stop-color="#24eddb" stop-opacity="0"/>
      <stop offset="1" stop-color="#24eddb" stop-opacity=".28"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#depth)"/>
  <g fill="none" stroke="url(#fade)" stroke-width="2">${contours}</g>
  <g transform="translate(388 39) scale(3.3125)">${artwork(mark)}</g>
  <g transform="translate(320 479) scale(.912)">${artwork(wordmark)}</g>
</svg>`;
await sharp(Buffer.from(preview), { density: 144 }).resize(1200)
  .jpeg({ quality: 92, chromaSubsampling: "4:4:4" })
  .toFile(file("assets/escoapesca-share-v1.jpg"));

// Render each frame on its target pixel grid so the eye and barb stay distinct.
const sizes = [16, 32, 48];
const directory = Buffer.alloc(6 + 16 * sizes.length);
directory.writeUInt16LE(1, 2); // ICO
directory.writeUInt16LE(sizes.length, 4);
const frames = [];
let offset = directory.length;
for (const size of sizes) {
  const frame = await sharp(file("assets/favicon.svg"), { density: 72 * size / 32 }).png().toBuffer();
  const entry = 6 + 16 * frames.length;
  directory[entry] = directory[entry + 1] = size;
  directory.writeUInt16LE(1, entry + 4);
  directory.writeUInt16LE(32, entry + 6);
  directory.writeUInt32LE(frame.length, entry + 8);
  directory.writeUInt32LE(offset, entry + 12);
  frames.push(frame);
  offset += frame.length;
}
await writeFile(file("favicon.ico"), Buffer.concat([directory, ...frames]));
await copyFile(file("favicon.ico"), file(app + "favicon.ico"));

function tile(scale) {
  return mark.replace("</defs>", `</defs>
  <rect width="128" height="128" fill="#06121C"/>
  <g transform="translate(64 64) scale(${scale}) translate(-64 -64)">`).replace("</svg>", "  </g>\n</svg>");
}

async function png(svg, size, name) {
  await sharp(Buffer.from(svg), { density: 1152 }).resize(size).removeAlpha().png().toFile(file(name));
}

for (const size of [192, 512]) {
  await png(tile(0.88), size, app + `icon-${size}.png`);
}
await png(tile(0.84), 180, app + "apple-touch-icon.png");
await copyFile(file(app + "apple-touch-icon.png"), file("assets/apple-touch-icon.png"));
// Keep the entire silhouette in the central 80% diameter safe circle.
await png(tile(0.64), 512, app + "icon-maskable-512.png");
await copyFile(file(app + "icon-maskable-512.png"), file("assets/icon-maskable-512.png"));
await writeFile(file("logo-escoapesca-instagram.svg"), tile(0.76));
await png(tile(0.76), 1080, "logo-escoapesca-instagram.png");
