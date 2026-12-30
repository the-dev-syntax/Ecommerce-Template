// The local catalog is already compressed. Serve its original WebP instead
// of waiting for a second resize on the first visit to each product.
export function isCatalogWebp(src: string) {
  return /^\/images\/naqaa\/[^/]+\.webp$/.test(src)
}
