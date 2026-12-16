import { env } from "@/lib/env";

export const FLYER_BUCKET = "flyers";
export const FLYER_MAX_BYTES = 4 * 1024 * 1024;
export const FLYER_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** URL pública de un flyer a partir de su ruta en Storage. */
export function flyerUrl(path: string): string {
  return `${env.supabaseUrl}/storage/v1/object/public/${FLYER_BUCKET}/${path}`;
}
