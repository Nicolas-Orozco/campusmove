/** Límites de la entrada y detección del tipo real de cada imagen. */
import { AppError } from '../../lib/errors.js';

export const INPUT_LIMITS = {
  images: 5,
  imageBytes: 4 * 1024 * 1024,
  totalImageBytes: 10 * 1024 * 1024,
  textChars: 20_000,
  /** Margen para el texto y las cabeceras multipart. */
  requestBytes: 11 * 1024 * 1024,
} as const;

export type ImageType = 'image/png' | 'image/jpeg' | 'image/webp';
export interface ImageInput {
  mimeType: ImageType;
  bytes: Uint8Array;
}
export interface ExtractionInput {
  text: string | null;
  images: ImageInput[];
}

export function detectImageType(bytes: Uint8Array): ImageType | null {
  const startsWith = (signature: number[], offset = 0) =>
    signature.every((byte, i) => bytes[offset + i] === byte);
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) {
    return 'image/webp';
  }
  return null;
}

export function parseInput(text: string | null, files: Uint8Array[]): ExtractionInput {
  const trimmed = text?.trim() || null;
  if (!trimmed && files.length === 0) {
    throw new AppError(400, 'empty_input', 'Envía texto, imágenes o ambos.');
  }
  if (trimmed && trimmed.length > INPUT_LIMITS.textChars) {
    throw new AppError(413, 'text_too_long', 'El texto supera los 20 000 caracteres.');
  }
  if (files.length > INPUT_LIMITS.images) {
    throw new AppError(413, 'too_many_images', 'Se admiten como máximo 5 imágenes.');
  }
  const total = files.reduce((sum, file) => sum + file.byteLength, 0);
  if (
    total > INPUT_LIMITS.totalImageBytes ||
    files.some((file) => file.byteLength > INPUT_LIMITS.imageBytes)
  ) {
    throw new AppError(413, 'images_too_large', 'Máximo 4 MiB por imagen y 10 MiB en total.');
  }

  const images = files.map((bytes) => {
    const mimeType = detectImageType(bytes);
    if (!mimeType) {
      throw new AppError(415, 'unsupported_image', 'Solo se admiten imágenes PNG, JPEG o WebP.');
    }
    return { mimeType, bytes };
  });
  return { text: trimmed, images };
}

export const sourceIds = ({ text, images }: ExtractionInput): string[] => [
  ...images.map((_, i) => `image-${i + 1}`),
  ...(text ? ['text'] : []),
];
