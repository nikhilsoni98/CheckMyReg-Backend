import QRCode from 'qrcode';
import { env } from '../config/env.js';

export function buildPublicUrl(publicId) {
  return `${env.PUBLIC_SITE_URL}/ru/${publicId}`;
}

export async function generateQrSvg(publicUrl) {
  return QRCode.toString(publicUrl, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 320,
    color: {
      dark: '#1c1917',
      light: '#ffffff',
    },
  });
}

export async function generateQrDataUrl(publicUrl) {
  return QRCode.toDataURL(publicUrl, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 512,
    color: {
      dark: '#1c1917',
      light: '#ffffff',
    },
  });
}

export async function generateQrPngBuffer(publicUrl) {
  return QRCode.toBuffer(publicUrl, {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: 3,
    width: 1024,
    color: {
      dark: '#1c1917',
      light: '#ffffff',
    },
  });
}
