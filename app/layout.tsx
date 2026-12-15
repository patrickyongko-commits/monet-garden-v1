import './globals.css'
import type { Metadata } from 'next'
export const metadata: Metadata={title:'MONET GARDEN · Sales Management Portal',description:'Florist, driver, sales and delivery management portal for MONET GARDEN SDN BHD'}
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
