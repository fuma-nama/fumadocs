import { ascii, readUInt16LE, readUInt32LE, signature, sliceEq } from '../lib/binary';
import type { ImageSizeResult, Parser } from '../types';

const SIG_RIFF = signature('RIFF');
const SIG_WEBP = signature('WEBP');
const VP8_START_CODE = [0x9d, 0x01, 0x2a];

function result(width: number, height: number): ImageSizeResult {
  return { width, height, type: 'webp', mime: 'image/webp' };
}

export const webp: Parser = (data) => {
  if (!sliceEq(data, 0, SIG_RIFF) || !sliceEq(data, 8, SIG_WEBP)) return;

  // the spec puts the chunk with the size first, so its offsets are fixed
  switch (ascii(data, 12, 16)) {
    // lossy
    case 'VP8 ':
      if (data.length < 30 || !sliceEq(data, 23, VP8_START_CODE)) return;
      return result(readUInt16LE(data, 26) & 0x3fff, readUInt16LE(data, 28) & 0x3fff);
    // lossless
    case 'VP8L': {
      if (data.length < 25 || data[20] !== 0x2f) return;
      const bits = readUInt32LE(data, 21);
      return result((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
    }
    // extended (alpha, animation, ...)
    case 'VP8X':
      if (data.length < 30) return;
      return result(
        (readUInt16LE(data, 24) | (data[26] << 16)) + 1,
        (readUInt16LE(data, 27) | (data[29] << 16)) + 1,
      );
  }
};
