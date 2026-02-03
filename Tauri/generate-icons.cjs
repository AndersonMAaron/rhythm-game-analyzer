const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

// Create a simple colored square as the base icon
const size = 512;
const svg = `
<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${size}" height="${size}" fill="#667eea"/>
  <text x="50%" y="50%" font-family="Arial" font-size="200" fill="white" text-anchor="middle" dy=".3em">🎸</text>
</svg>
`;

const iconsDir = path.join(__dirname, 'src-tauri', 'icons');

// Ensure icons directory exists
if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir, { recursive: true });
}

async function generateIcons() {
  const buffer = Buffer.from(svg);
  
  // Generate PNG icons
  await sharp(buffer)
    .resize(32, 32)
    .png()
    .toFile(path.join(iconsDir, '32x32.png'));
  
  await sharp(buffer)
    .resize(128, 128)
    .png()
    .toFile(path.join(iconsDir, '128x128.png'));
  
  await sharp(buffer)
    .resize(256, 256)
    .png()
    .toFile(path.join(iconsDir, '128x128@2x.png'));
  
  await sharp(buffer)
    .resize(512, 512)
    .png()
    .toFile(path.join(iconsDir, 'icon.png'));

  // Generate proper .ico file for Windows
  // ICO files need multiple sizes embedded
  const icoSizes = [16, 32, 48, 64, 128, 256];
  const icoBuffers = [];
  
  for (const size of icoSizes) {
    const buf = await sharp(buffer)
      .resize(size, size)
      .png()
      .toBuffer();
    icoBuffers.push(buf);
  }
  
  // Convert PNGs to ICO format
  const { default: pngToIco } = await import('png-to-ico');
  const icoBuffer = await pngToIco(icoBuffers);
  fs.writeFileSync(path.join(iconsDir, 'icon.ico'), icoBuffer);

  // For .icns (macOS), just use a large PNG for now
  // Proper ICNS generation requires macOS-specific tools
  await sharp(buffer)
    .resize(1024, 1024)
    .png()
    .toFile(path.join(iconsDir, 'icon.icns'));

  console.log('Icons generated successfully!');
  console.log('✓ icon.ico created with proper Windows ICO format');
  console.log('Note: icon.icns is a PNG file. For proper macOS builds, generate it on macOS.');
}

generateIcons().catch(console.error);
