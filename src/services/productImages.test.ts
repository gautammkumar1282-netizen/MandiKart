import { describe, expect, it } from 'vitest'
import { PRODUCT_IMAGE_MAX_BYTES, validateProductImage } from './productImages'

function file(type: string, size: number) {
  return { type, size }
}

describe('validateProductImage', () => {
  it('accepts every image type the bucket allows', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']) {
      expect(validateProductImage(file(type, 1024))).toBeUndefined()
    }
  })

  it('rejects unsupported formats', () => {
    expect(validateProductImage(file('image/svg+xml', 1024))).toMatch(/JPEG/)
    expect(validateProductImage(file('application/pdf', 1024))).toMatch(/JPEG/)
  })

  it('rejects photos larger than the bucket limit', () => {
    expect(validateProductImage(file('image/png', PRODUCT_IMAGE_MAX_BYTES + 1))).toMatch(/5 MB/)
  })

  it('rejects empty files', () => {
    expect(validateProductImage(file('image/png', 0))).toMatch(/empty/)
  })
})
