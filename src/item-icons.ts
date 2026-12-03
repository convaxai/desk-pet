const iconUrls = import.meta.glob<string>('./assets/items/*.png', {
  eager: true,
  import: 'default',
  query: '?url',
})

const iconImages: Record<string, HTMLImageElement> = {}

export function itemIconUrl(id: string): string | undefined {
  return iconUrls[`./assets/items/${id}.png`]
}

export function itemIconHtml(id: string, fallbackEmoji: string, alt = ''): string {
  const url = itemIconUrl(id)
  if (!url) return fallbackEmoji
  return `<img class="item-icon" src="${url}" alt="${alt}" draggable="false" />`
}

export function itemIconImage(id: string): HTMLImageElement | undefined {
  const existing = iconImages[id]
  if (existing) return existing.complete && existing.naturalWidth > 0 ? existing : undefined
  const url = itemIconUrl(id)
  if (!url) return undefined
  const img = new Image()
  img.src = url
  iconImages[id] = img
  return img.complete && img.naturalWidth > 0 ? img : undefined
}
