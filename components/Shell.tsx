'use client'
import Link from 'next/link'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { supabase } from '@/lib/supabase'

const groups=[
 {label:'Workspace',items:[['Dashboard','/','⌂'],['Orders','/orders','▤'],['Delivery','/delivery','↗']]},
 {label:'Team',items:[['Customers','/customers','◎']]},
 {label:'Reports',items:[['Delivery Report','/delivery-report','▥'],['Sales Report','/reports','⌁']]}
]
export default function Shell({children,active}:{children:ReactNode,active:string}){
 return <div className="wrap"><aside className="side">
  <div className="brandBlock"><Image src="/logo.png" alt="MONET GARDEN" width={138} height={138} className="logo"/><span className="brandCaption">FLOWERS · PEOPLE · OPERATIONS</span></div>
  <nav className="nav" aria-label="Main navigation">{groups.map(group=><div className="navGroup" key={group.label}><div className="navHeading">{group.label}</div>{group.items.map(([name,href,glyph])=><Link key={href} className={active===name?'active':''} href={href}><span className="navIcon" aria-hidden="true">{glyph}</span><span>{name}</span>{active===name&&<span className="navActiveMark" aria-hidden="true"/>}</Link>)}</div>)}</nav>
  <div className="sideFooter"><div className="sideFooterBrand"><span className="sideFooterDot"/><div><strong>MONET GARDEN</strong><small>Sales Management</small></div></div><button className="signOutBtn" onClick={()=>supabase.auth.signOut()}><span aria-hidden="true">↪</span> Sign out</button></div>
 </aside><main className="main">{children}</main></div>
}
