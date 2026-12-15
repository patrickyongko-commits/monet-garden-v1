import './globals.css'
import type { Metadata } from 'next'
import { Manrope, Cormorant_Garamond } from 'next/font/google'

const manrope = Manrope({ subsets: ['latin'], weight: ['400','500','600','700','800'], variable: '--font-manrope', display: 'swap' })
const cormorant = Cormorant_Garamond({ subsets: ['latin'], weight: ['400','500','600','700'], style: ['normal','italic'], variable: '--font-display', display: 'swap' })

export const metadata: Metadata={title:'MONET GARDEN · Management Portal',description:'Florist, driver, sales and delivery management portal for MONET GARDEN SDN BHD',icons:{icon:'/logo.png',shortcut:'/logo.png',apple:'/logo.png'}}
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body className={`${manrope.variable} ${cormorant.variable}`}>{children}</body></html>}
