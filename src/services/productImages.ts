import { getSupabase } from '../lib/supabase'

export const PRODUCT_IMAGE_BUCKET = 'products'
export const PRODUCT_IMAGE_MAX_BYTES = 5 * 1024 * 1024

const imageExtensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
}

export const PRODUCT_IMAGE_ACCEPT = Object.keys(imageExtensions).join(',')

export function validateProductImage(file: { type: string; size: number }): string | undefined {
  if (!imageExtensions[file.type]) {
    return 'Use a JPEG, PNG, WebP, AVIF or GIF image.'
  }
  if (file.size <= 0) {
    return 'That file looks empty. Choose another image.'
  }
  if (file.size > PRODUCT_IMAGE_MAX_BYTES) {
    return 'Keep product photos under 5 MB.'
  }
  return undefined
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

/**
 * Uploads a product photo to the public `products` bucket and returns its
 * public URL. Files are grouped by product slug, e.g.
 * products/tomato/1712345678901-a1b2c3.webp.
 */
export async function uploadProductImage(file: File, nameHint: string): Promise<string> {
  const problem = validateProductImage(file)
  if (problem) throw new Error(problem)

  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase is not configured, so photos cannot be uploaded.')

  const folder = slugify(nameHint) || 'products'
  const extension = imageExtensions[file.type]
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`

  const { error } = await supabase.storage.from(PRODUCT_IMAGE_BUCKET).upload(path, file, {
    cacheControl: '31536000',
    contentType: file.type,
    upsert: false,
  })
  if (error) throw new Error(error.message || 'The photo could not be uploaded.')

  const { data } = supabase.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(path)
  if (!data.publicUrl) throw new Error('The uploaded photo URL could not be created.')
  return data.publicUrl
}
