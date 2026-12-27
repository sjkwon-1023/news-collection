const paths = {
  bookmark: '<path d="M6 4a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 18 4v17l-6-4.5L6 21Z"/>',
  adjust: '<path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/>',
  close: '<path d="m5 5 14 14M5 19 19 5"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  back: '<path d="M21 12H3m8-8-8 8 8 8"/>',
  up: '<path d="m5 15 7-7 7 7"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  open: '<path d="M13 4h7v7m0-7L9 15M9 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4"/>',
  globe: '<circle cx="12" cy="12" r="9.25"/><ellipse cx="12" cy="12" rx="4.3" ry="9.25"/><path d="M3 12h18"/>',
}

export function icon(key: keyof typeof paths) {
  return `<svg class="icon ${key}" width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${paths[key]}</svg>`
}

export function sunrise() {
  const rays = Array.from({length: 23}, (_, i) =>
    `<path transform="rotate(${(i + 1) * 7.5} 32 32)" d="M14 32H${i % 2 ? 2 : 7}" stroke-width="${i % 2 ? 1.45 : 1.1}"/>`,
  )
  return `<svg class="sun" viewBox="0 0 64 48" fill="none" stroke="currentColor" aria-hidden="true">
    ${rays.join('')}<path d="M17 32a15 15 0 0 1 30 0Z" fill="currentColor"/>
    <path d="M1 32.5h62M6 37h52M15 41h34M24 45h16" stroke-width="2"/>
  </svg>`
}
