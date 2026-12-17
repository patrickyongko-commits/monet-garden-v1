// MONET GARDEN letterhead for every printed document (order ticket, delivery and driver reports).
// Fill in the contact lines below and they appear on every print; empty lines are left out.
export const COMPANY = {
  name: 'MONET GARDEN SDN BHD',
  tagline: 'Wholesale & retail trade of flowers · Kuching, Sarawak',
  registration: '202501007755',   // SSM company registration no.
  address: 'Ground Floor, Lot 7017, Section 64, Jalan Pending, Poh Ming Park, 93450 Kuching, Sarawak',
  phone: '017-944 1091',
  email: '',
  instagram: '@monetgardensarawak',
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c])
const contactLine = () => [COMPANY.registration && `SSM ${COMPANY.registration}`, COMPANY.address, COMPANY.phone && `Tel ${COMPANY.phone}`, COMPANY.email, COMPANY.instagram && `IG ${COMPANY.instagram}`].filter(Boolean).map(esc).join(' · ')

// Faint MONET GARDEN brand flower (company VI) as a watermark, drawn once per page.
const FLOWER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='-463 -478 926 900'><mask id='h'><rect x='-500' y='-500' width='1000' height='1000' fill='white'/><circle r='139' fill='black'/></mask><g mask='url(%23h)' fill='%23761f2d'><circle cx='0.0' cy='-300.0' r='177'/><circle cx='285.3' cy='-92.7' r='177'/><circle cx='176.3' cy='242.7' r='177'/><circle cx='-176.3' cy='242.7' r='177'/><circle cx='-285.3' cy='-92.7' r='177'/><circle r='240'/></g></svg>`

export function letterheadCSS(origin: string) {
  return `
@font-face{font-family:'MG Display';src:url('${origin}/fonts/CormorantGaramond-600.woff2') format('woff2');font-weight:600}
@font-face{font-family:'MG Sans';src:url('${origin}/fonts/Inter-Variable.woff2') format('woff2');font-weight:100 900}
@page{margin:16mm 14mm 18mm}
html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:'MG Sans',Arial,sans-serif!important;color:#1d1d1f}
.mg-lh{display:flex;align-items:center;gap:14px;padding:10px 0 12px;margin:0 0 16px;border-top:4px solid #761f2d;border-bottom:1.5px solid #761f2d;position:relative}
.mg-lh img{width:54px;height:54px;object-fit:contain}
.mg-lh .co{flex:1;min-width:0}
.mg-lh .co b{display:block;font-family:'MG Display',Georgia,serif;font-weight:600;font-size:22px;letter-spacing:.02em;color:#761f2d;line-height:1.1}
.mg-lh .co span{display:block;font-size:9.5px;letter-spacing:.08em;text-transform:uppercase;color:#6f6462;margin-top:3px}
.mg-lh .co small{display:block;font-size:9px;color:#6f6462;margin-top:2px}
.mg-lh .doc{text-align:right}
.mg-lh .doc b{display:block;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#1d1d1f}
.mg-lh .doc span{display:block;font-size:9.5px;color:#6f6462;margin-top:3px}
.mg-wm{position:fixed;right:-30mm;bottom:-24mm;width:120mm;height:120mm;opacity:.035;background:url("data:image/svg+xml;utf8,${FLOWER_SVG}") no-repeat center/contain;pointer-events:none;z-index:0}
.mg-ft{position:fixed;left:0;right:0;bottom:-10mm;font-size:8.5px;color:#8a7f7d;border-top:.5px solid #d9d0cb;padding-top:4px;display:flex;justify-content:space-between}
.mg-lh,.mg-ft{z-index:1}
`
}

// Print windows are blank pages that sometimes print before an image URL has loaded,
// so copy the logo that is already on screen (the sidebar logo) into the document as a data URL.
function logoSrc(origin: string) {
  try {
    const img = Array.from(document.images).find(i => /logo/.test(i.currentSrc || i.src) && i.complete && i.naturalWidth > 0)
    if (img) {
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight
      c.getContext('2d')?.drawImage(img, 0, 0)
      return c.toDataURL('image/png')
    }
  } catch {}
  return `${origin}/logo.png`
}

export function letterheadHeader(origin: string, title: string, subtitle = '') {
  const printed = new Date().toLocaleString('en-MY', { dateStyle: 'medium', timeStyle: 'short' })
  const contact = contactLine()
  return `<div class="mg-wm"></div><header class="mg-lh"><img src="${typeof document !== 'undefined' ? logoSrc(origin) : origin + '/logo.png'}" alt=""/><div class="co"><b>${esc(COMPANY.name)}</b><span>${esc(COMPANY.tagline)}</span>${contact ? `<small>${contact}</small>` : ''}</div><div class="doc"><b>${esc(title)}</b><span>${esc(subtitle || 'Printed ' + printed)}</span></div></header>`
}

export function letterheadFooter() {
  return `<footer class="mg-ft"><span>${esc(COMPANY.name)} · ${esc(COMPANY.tagline.split('·').pop()?.trim() || '')}</span><span>Thank you for choosing Monet Garden</span></footer>`
}

// Wrap a full print-window HTML document with the letterhead (CSS in <head>, header after <body>, footer before </body>).
export function withLetterhead(html: string, title: string, subtitle = '') {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return html
    .replace('</head>', `<style>${letterheadCSS(origin)}</style></head>`)
    .replace(/<body([^>]*)>/, (m) => `${m}${letterheadHeader(origin, title, subtitle)}`)
    .replace('</body>', `${letterheadFooter()}</body>`)
}
