// Script pour générer un favicon.ico minimal (1x1 pixel transparent)
const fs = require('fs');
const path = require('path');

// ICO header minimal : 1 image 16x16 en RGBA
// Format ICO binaire minimal valide
const ico = Buffer.from([
  // ICO Header
  0x00, 0x00, // Reserved
  0x01, 0x00, // Type: ICO
  0x01, 0x00, // Image count: 1
  // Image directory entry
  0x10,       // Width: 16
  0x10,       // Height: 16
  0x00,       // Color count: 0 (truecolor)
  0x00,       // Reserved
  0x01, 0x00, // Color planes
  0x20, 0x00, // Bits per pixel: 32
  // Size of image data (40 header + 16*16*4 = 1064 bytes) = 0x428
  0x28, 0x04, 0x00, 0x00,
  // Offset to image data = 22 (6 header + 16 dir entry)
  0x16, 0x00, 0x00, 0x00,
  // BITMAPINFOHEADER (40 bytes)
  0x28, 0x00, 0x00, 0x00, // Header size
  0x10, 0x00, 0x00, 0x00, // Width: 16
  0x20, 0x00, 0x00, 0x00, // Height: 32 (16*2 for ICO mask)
  0x01, 0x00,             // Planes
  0x20, 0x00,             // Bits: 32
  0x00, 0x00, 0x00, 0x00, // Compression: none
  0x00, 0x04, 0x00, 0x00, // Image size
  0x00, 0x00, 0x00, 0x00, // X pixels per meter
  0x00, 0x00, 0x00, 0x00, // Y pixels per meter
  0x00, 0x00, 0x00, 0x00, // Colors used
  0x00, 0x00, 0x00, 0x00, // Colors important
]);

// Pixel data: 16x16 BGRA (bleu logistique #1e40af avec alpha)
const pixels = Buffer.alloc(16 * 16 * 4);
for (let i = 0; i < 16 * 16; i++) {
  // BGRA: bleu foncé logistique
  pixels[i * 4 + 0] = 0xaf; // B
  pixels[i * 4 + 1] = 0x40; // G
  pixels[i * 4 + 2] = 0x1e; // R
  pixels[i * 4 + 3] = 0xff; // A
}
// AND mask (16x16 / 8 bytes per row, padded to 4 bytes = 4 bytes * 16 rows = 64 bytes)
const mask = Buffer.alloc(16 * 4, 0x00);

const out = Buffer.concat([ico, pixels, mask]);
const outPath = path.join(__dirname, '..', 'public', 'favicon.ico');
fs.writeFileSync(outPath, out);
console.log('favicon.ico créé :', outPath, out.length, 'bytes');

