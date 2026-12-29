import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** YYYY-MM-DD en hora local: toISOString() daría el día siguiente por la noche en América. */
export function fechaLocal(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const aBlob = (canvas: HTMLCanvasElement, tipo: string, calidad: number) =>
  new Promise<Blob | null>(resolve => canvas.toBlob(resolve, tipo, calidad));

/**
 * Antes de subir: reduce el tamaño y convierte a WebP (JPEG si el navegador no sabe).
 * maxDim: lado máximo en px. Si algo falla, devuelve el archivo original.
 */
export async function compressImage(file: File, maxDim = 1200, quality = 0.8): Promise<File> {
  // Un GIF perdería la animación al pasar por el canvas.
  if (file.type === 'image/gif') return file;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();

    const escala = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width  = Math.round(img.width * escala);
    canvas.height = Math.round(img.height * escala);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    let blob = await aBlob(canvas, 'image/webp', quality);
    // Sin soporte de WebP el navegador devuelve PNG, que pesa mucho más.
    if (blob?.type !== 'image/webp') blob = await aBlob(canvas, 'image/jpeg', quality);
    // Si no se redujo ni ganó peso, se queda el original.
    if (!blob || (escala === 1 && blob.size >= file.size)) return file;

    const extension = blob.type === 'image/webp' ? 'webp' : 'jpg';
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.${extension}`, { type: blob.type });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Pide a Drive la miniatura del ancho justo; otras direcciones quedan igual. */
export function miniatura(url: string, ancho: number) {
  return url.includes('drive.google.com/thumbnail') ? url.replace(/([?&]sz=w)\d+/, `$1${ancho}`) : url;
}

/** Ancho que pide el visor, según la pantalla (en pasos de 400 para aprovechar la caché). */
export function anchoVisor() {
  const px = window.innerWidth * Math.min(window.devicePixelRatio || 1, 2);
  return Math.min(1200, Math.ceil(px / 400) * 400);
}

/** Adelanta la descarga del póster grande al acercar el cursor o tocar. */
export function precargar(url: string | null) {
  if (url) new Image().src = miniatura(url, anchoVisor());
}
