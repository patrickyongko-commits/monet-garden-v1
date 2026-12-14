'use client'
import Link from 'next/link'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { supabase } from '@/lib/supabase'

const items=[
 {label:'Workspace',links:[['Dashboard','/'],['Orders','/orders'],['Customers','/customers']]},
 {label:'Operations',links:[['Florists','/florists'],['Delivery','/delivery']]},
 {label:'Performance',links:[['Driver Commission','/delivery-report'],['Sales Report','/reports']]}
] as const

export default function Shell({children,active}:{children:ReactNode,active:string}){
 const pathname=usePathname()
 return <div className={'wrap '+(pathname==='/login'?'loginRoute':'')}>
  <aside className="side">
   <Link href="/" aria-label="MONET GARDEN Dashboard"><Image src="/logo.png" alt="MONET GARDEN" width={145} height={145} className="logo"/></Link>
   <div className="workspaceLabel"><span>MANAGEMENT PORTAL</span><strong>MONET GARDEN</strong></div>
   <nav className="nav" aria-label="Main navigation">
    {items.map(group=><div className="navGroup" key={group.label}>
     <div className="navGroupLabel">{group.label}</div>
     {group.links.map(([label,href])=><Link key={href} className={(active===label||pathname===href||(href!=='/'&&pathname.startsWith(href+'/'))||(href==='/orders'&&pathname==='/orders/deleted')||(href==='/delivery'&&pathname==='/delivery/deleted'))?'active':''} href={href}>{label}</Link>)}
    </div>)}
   </nav>
   <div className="sideFooter"><div className="sideFooterCaption">MONET GARDEN SDN BHD</div><button className="signOutBtn" onClick={()=>void supabase.auth.signOut()}>Sign out</button></div>
  </aside>
  <main className="main">{children}</main>
 </div>
}
