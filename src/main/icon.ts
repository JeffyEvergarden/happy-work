// 托盘图标不依赖图片文件：自己画一张小多啦A梦，再编成 PNG。
// Electron 在视网膜屏上用 44 像素、scaleFactor 2，显示成 22 点。

import zlib from 'node:zlib';

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let index = 0; index < buffer.length; index += 1) {
    crc ^= buffer[index];
    for (let bit = 0; bit < 8; bit += 1) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const name = Buffer.from(type, 'ascii');
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  return Buffer.concat([length, name, data, checksum]);
}

// 每行第一个字节是 PNG 滤镜类型，0 表示不滤镜。颜色类型 6 是带透明通道的真彩。
function encodePng(width: number, height: number, rgba: Buffer): Buffer {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 4 + 1);
    raw[row] = 0;
    rgba.copy(raw, row + 1, y * width * 4, (y + 1) * width * 4);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function createTrayPng(size: number): Buffer {
  const pixels = Buffer.alloc(size * size * 4);
  const center = (size - 1) / 2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = x - center;
      const dy = y - center;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const offset = (y * size + x) * 4;
      let red = 0;
      let green = 0;
      let blue = 0;
      let alpha = 0;
      if (distance <= size * 0.48) {
        red = 30;
        green = 154;
        blue = 224;
        alpha = 255;
        const faceX = dx / (size * 0.3);
        const faceY = (dy - size * 0.05) / (size * 0.26);
        if (faceX * faceX + faceY * faceY <= 1 && dy > -size * 0.08) {
          red = 255;
          green = 255;
          blue = 255;
        }
        const drawEye = (eyeX: number): boolean => {
          const ex = (x - eyeX) / (size * 0.075);
          const ey = (y - (center - size * 0.08)) / (size * 0.095);
          return ex * ex + ey * ey <= 1;
        };
        const leftEye = center - size * 0.15;
        const rightEye = center + size * 0.15;
        if (drawEye(leftEye) || drawEye(rightEye)) {
          red = 255;
          green = 255;
          blue = 255;
          const drawPupil = (eyeX: number): boolean => {
            const px = x - (eyeX + size * 0.015);
            const py = y - (center - size * 0.05);
            return px * px + py * py <= (size * 0.028) ** 2;
          };
          if (drawPupil(leftEye) || drawPupil(rightEye)) {
            red = 36;
            green = 50;
            blue = 70;
          }
        }
        const noseX = x - center;
        const noseY = y - (center + size * 0.03);
        if (noseX * noseX + noseY * noseY <= (size * 0.045) ** 2) {
          red = 238;
          green = 50;
          blue = 50;
        }
        const bellX = x - center;
        const bellY = y - (center + size * 0.31);
        if (bellX * bellX + bellY * bellY <= (size * 0.075) ** 2) {
          red = 246;
          green = 196;
          blue = 69;
        }
      }
      pixels[offset] = red;
      pixels[offset + 1] = green;
      pixels[offset + 2] = blue;
      pixels[offset + 3] = alpha;
    }
  }
  return encodePng(size, size, pixels);
}

export { createTrayPng };
