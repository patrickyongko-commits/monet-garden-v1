import './globals.css'
import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'

// One typeface for the whole portal: Inter (SIL Open Font License, see app/fonts/Inter-OFL-LICENSE.txt),
// self-hosted so it renders the same on Windows, Mac, iPhone and Android.
// The class goes on <html> so the --font-inter variable is visible to :root, where --font-ui is defined.
const inter = localFont({
  src: [
    { path: './fonts/Inter-Variable.woff2', weight: '100 900', style: 'normal' },
    { path: './fonts/Inter-Variable-Italic.woff2', weight: '100 900', style: 'italic' },
  ],
  variable: '--font-inter',
  display: 'swap',
})

// Display serif for the large greeting on the video banners only (also SIL OFL).
const cormorant = localFont({
  src: [
    { path: './fonts/CormorantGaramond-600.woff2', weight: '600', style: 'normal' },
    { path: './fonts/CormorantGaramond-500-Italic.woff2', weight: '500', style: 'italic' },
  ],
  variable: '--font-cormorant',
  display: 'swap',
})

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

export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en" className={`${inter.variable} ${cormorant.variable}`}><body>{children}</body></html>}
