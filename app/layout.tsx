import './globals.css'
import type { Metadata, Viewport } from 'next'

// Note: the Manrope / Cormorant Garamond web fonts were removed here. Their CSS variables were never
// reachable from the styles in globals.css, so the portal has always rendered in the system font —
// loading them only cost ~100 KB on every first visit without changing how anything looked.

export const metadata: Metadata = {
  title: 'MONET GARDEN · Management Portal',
  description: 'Florist, driver, sales and delivery management portal for MONET GARDEN SDN BHD',
  icons: { icon: '/logo.png', shortcut: '/logo.png', apple: '/logo.png' },
  openGraph: {
    title: 'MONET GARDEN · Management Portal',
    description: 'Staff portal for orders, florists, delivery and sales — MONET GARDEN SDN BHD, Kuching.',
    siteName: 'MONET GARDEN SDN BHD',
    type: 'website',
    images: [{ url: '/og-image.jpg', width: 1200, height: 630, alt: 'MONET GARDEN Management Portal' }],
  },
  robots: { index: false, follow: false },
}

export const viewport: Viewport = { themeColor: '#761f2d' }

export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
