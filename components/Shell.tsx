'use client'
import Link from 'next/link'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

const navGroups = [
  { label: 'Workspace', items: [{ name: 'Dashboard', href: '/' }, { name: 'Orders', href: '/orders' }, { name: 'Delivery', href: '/delivery' }] },
  { label: 'Team', items: [{ name: 'Florist Portal', href: '/florists' }, { name: 'Driver Portal', href: '/drivers' }, { name: 'Customer Portal', href: '/customers' }] },
  { label: 'Reports', items: [{ name: 'Florist Sales Report', href: '/reports' }, { name: 'Driver Delivery Report', href: '/delivery-report' }] },
  { label: 'Administration', items: [{ name: 'Settings', href: '/admin' }] },
]

export default function Shell({children,active}:{children:ReactNode,active:string}){
 const [isAdmin,setIsAdmin]=useState(false)
 useEffect(()=>{let alive=true;(async()=>{const {data:{user}}=await supabase.auth.getUser();if(!user)return;const {data:profile}=await supabase.from('profiles').select('role').eq('id',user.id).maybeSingle();if(alive)setIsAdmin(profile?.role==='admin')})();return()=>{alive=false}},[])
 return <div className="wrap">
  <aside className="side">
   <Image src="/logo.png" alt="MONET GARDEN" width={110} height={110} className="logo"/>
   <div className="portalBrand"><span>MONET GARDEN</span><small>SALES MANAGEMENT</small></div>
   <nav className="nav">{navGroups.filter(group=>group.label!=='Administration'||isAdmin).map(group=><section className="navGroup" key={group.label}><div className="navGroupLabel">{group.label}</div>{group.items.map(item=><Link key={item.href} className={active===item.name?'active':''} href={item.href}>{item.name}</Link>)}</section>)}</nav>
   <button className="signOutBtn" onClick={()=>supabase.auth.signOut()}>Sign out</button>
  </aside>
  <main className="main">{children}</main>
 </div>
}
