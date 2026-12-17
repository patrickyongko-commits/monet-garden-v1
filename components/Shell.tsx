'use client'
import Link from 'next/link'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

const navGroups = [
  { label: 'Workspace', items: [{ name: 'Dashboard', href: '/' }, { name: 'Orders', href: '/orders' }, { name: 'Delivery', href: '/delivery' }, { name: 'Marketing', href: '/marketing' }] },
  { label: 'Team', items: [{ name: 'Florist Portal', href: '/florists' }, { name: 'Driver Portal', href: '/drivers' }, { name: 'Customer Portal', href: '/customers' }] },
  { label: 'Reports', items: [{ name: 'Florist Sales Report', href: '/reports' }, { name: 'Driver Delivery Report', href: '/delivery-report' }] },
  { label: 'Administration', items: [{ name: 'Settings', href: '/admin' }] },
]

export default function Shell({children,active}:{children:ReactNode,active:string}){
 const [isAdmin,setIsAdmin]=useState(false)
 // Phones: the sidebar becomes a slim top bar; the full menu opens from the "Menu" button.
 const [menuOpen,setMenuOpen]=useState(false)
 useEffect(()=>{let alive=true;(async()=>{const {data:{user}}=await supabase.auth.getUser();if(!user)return;const {data:profile}=await supabase.from('profiles').select('role').eq('id',user.id).maybeSingle();if(alive)setIsAdmin(profile?.role==='admin')})();return()=>{alive=false}},[])
 useEffect(()=>{if(!menuOpen)return;const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')setMenuOpen(false)};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[menuOpen])
 return <div className="wrap">
  <aside className={`side ${menuOpen?'menuOpen':''}`}>
   <div className="mobileBar">
    <Link href="/" className="mobileBarBrand" onClick={()=>setMenuOpen(false)}><Image src="/logo.png" alt="" width={32} height={32}/><span><strong>MONET GARDEN</strong><small>{active}</small></span></Link>
    <button type="button" className="mobileMenuButton" aria-expanded={menuOpen} aria-controls="portal-nav" onClick={()=>setMenuOpen(v=>!v)}>{menuOpen?'Close':'Menu'}</button>
   </div>
   <Image src="/logo.png" alt="MONET GARDEN" width={110} height={110} className="logo"/>
   <div className="portalBrand"><span>Monet Garden</span><small>Sales Management</small></div>
   <nav className="nav" id="portal-nav">{navGroups.filter(group=>group.label!=='Administration'||isAdmin).map(group=><section className="navGroup" key={group.label}><div className="navGroupLabel">{group.label}</div>{group.items.map(item=><Link key={item.href} className={active===item.name?'active':''} aria-current={active===item.name?'page':undefined} href={item.href} onClick={()=>setMenuOpen(false)}>{item.name}</Link>)}</section>)}</nav>
   <button className="signOutBtn" onClick={()=>supabase.auth.signOut()}>Sign Out</button>
  </aside>
  <main className="main">{children}</main>
 </div>
}
