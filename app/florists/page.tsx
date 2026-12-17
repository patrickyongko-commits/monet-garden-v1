'use client'
import {amount2,formatRM} from '@/lib/format'
import Image from 'next/image'
import Link from 'next/link'
import {useEffect,useMemo,useState} from 'react'
import {supabase} from '@/lib/supabase'
import Shell from '@/components/Shell'
import BannerMedia from '@/components/BannerMedia'

type CommissionTypeSummary={item:string;orders:number;quantity:number;sales:number;commission:number;rate:number}

const db=supabase

export default function Florists(){
  const [rows,setRows]=useState<any[]>([])
  const [name,setName]=useState(''),[phone,setPhone]=useState(''),[editingPhone,setEditingPhone]=useState('')
  const [editingId,setEditingId]=useState<string|null>(null)
  const [editingName,setEditingName]=useState('')
  const [msg,setMsg]=useState('')
  const [rates,setRates]=useState<any[]>([])
  const [commissionRows,setCommissionRows]=useState<any[]>([])
  const [allOrders,setAllOrders]=useState<any[]>([])
  const [savingRates,setSavingRates]=useState(false)
  const [isAdmin,setIsAdmin]=useState(false)
  const [applyFrom,setApplyFrom]=useState(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`})
  const [applying,setApplying]=useState(false)
  const [commissionMonth,setCommissionMonth]=useState(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`})

  async function load(){
    const {data:{user}}=await db.auth.getUser()
    const {data:profile}=user?await db.from('profiles').select('role').eq('id',user.id).maybeSingle():{data:null}
    setIsAdmin(profile?.role==='admin')
    const [{data,error},{data:rateData},{data:orders}]=await Promise.all([
      db.from('florists').select('*').order('name'),
      db.from('florist_commission_rates').select('*').order('order_type'),
      db.from('orders').select('id,created_at,order_date,florist_name,order_type,other_item_type,quantity,amount,status,florist_commission_rate,florist_commission_amount').is('deleted_at',null)
    ])
    if(error)setMsg(error.message); else setRows(data||[])
    setRates(rateData||[])
    setAllOrders(orders||[])
    setCommissionRows((orders||[]).filter((o:any)=>o.status!=='cancelled'))
  }
  async function saveRates(){
    setSavingRates(true);setMsg('')
    const payload=rates.map((r:any)=>({order_type:r.order_type,commission_rate:Math.min(100,Math.max(0,Number(r.commission_rate)||0)),updated_at:new Date().toISOString()}))
    const {error}=await db.from('florist_commission_rates').upsert(payload,{onConflict:'order_type'})
    if(error)setMsg(error.message);else{setMsg('Florist commission rates saved. New and edited orders will use these rates.');load()}
    setSavingRates(false)
  }
  function updateRate(type:string,value:string){setRates((old:any[])=>old.map(x=>x.order_type===type?{...x,commission_rate:value}:x))}
  const commissionRateFor=(o:any)=>{if(o.florist_commission_rate!==null&&o.florist_commission_rate!==undefined&&o.florist_commission_rate!=='')return Number(o.florist_commission_rate)||0;const current=rates.find((r:any)=>r.order_type===o.order_type);if(o.created_at&&current?.updated_at&&Date.parse(o.created_at)>=Date.parse(current.updated_at))return Number(current.commission_rate||0);return 0};const commissionFor=(o:any)=>{if(o.florist_commission_amount!==null&&o.florist_commission_amount!==undefined&&o.florist_commission_amount!=='')return Number(o.florist_commission_amount)||0;return Number((Number(o.amount||0)*commissionRateFor(o)/100).toFixed(2))};const commissionByFlorist=rows.map((f:any)=>{const own=commissionRows.filter((o:any)=>o.florist_name===f.name);const sales=own.reduce((n:number,o:any)=>n+Number(o.amount||0),0);const commission=own.reduce((n:number,o:any)=>n+commissionFor(o),0);return {...f,orders:own.length,sales,commission}})
  const commissionMonthOptions=Array.from({length:12},(_,i)=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-i);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`});
  const commissionByType=useMemo<CommissionTypeSummary[]>(()=>{const map=new Map<string,{orders:number;quantity:number;sales:number;commission:number}>();for(const o of commissionRows){if((o.order_date||'').slice(0,7)!==commissionMonth)continue;const key=o.order_type==='Others'&&o.other_item_type?`Others · ${o.other_item_type}`:(o.order_type||'Others');const item=map.get(key)||{orders:0,quantity:0,sales:0,commission:0};item.orders++;item.quantity+=Number(o.quantity||1);item.sales+=Number(o.amount||0);item.commission+=commissionFor(o);map.set(key,item)}return Array.from(map.entries()).map(([item,x])=>({item,...x,rate:x.sales>0?x.commission/x.sales*100:0})).sort((a,b)=>b.commission-a.commission)},[commissionRows,commissionMonth,rates]);
  const monthCommissionTotal=commissionByType.reduce((n:number,x:CommissionTypeSummary)=>n+x.commission,0);
  const monthCommissionSales=commissionByType.reduce((n:number,x:CommissionTypeSummary)=>n+x.sales,0);
  const monthCommissionOrders=commissionByType.reduce((n:number,x:CommissionTypeSummary)=>n+x.orders,0);
  const commissionMonthLabel=new Date(commissionMonth+'-01T00:00:00').toLocaleDateString('en-MY',{month:'long',year:'numeric'});
  const latestRateUpdate=rates.reduce((latest:any,r:any)=>!r.updated_at?latest:(!latest||new Date(r.updated_at)>new Date(latest)?r.updated_at:latest),null as string|null)
  useEffect(()=>{load()},[])

  // ── Apply the current rates to orders from a chosen date (e.g. 1 December) ──
  const rateByType=new Map(rates.map((r:any)=>[r.order_type,Number(r.commission_rate)||0]))
  const newCommission=(o:any)=>o.status==='cancelled'?0:Number((Number(o.amount||0)*(rateByType.get(o.order_type)??0)/100).toFixed(2))
  const applyRows=allOrders.filter((o:any)=>(o.order_date||'')>=applyFrom)
  const applyChanged=applyRows.filter((o:any)=>Number(o.florist_commission_amount??-1)!==newCommission(o)||Number(o.florist_commission_rate??-1)!==(o.status==='cancelled'?Number(o.florist_commission_rate??0):(rateByType.get(o.order_type)??0)))
  const applyBefore=applyRows.filter((o:any)=>o.status!=='cancelled').reduce((n:number,o:any)=>n+commissionFor(o),0)
  const applyAfter=applyRows.reduce((n:number,o:any)=>n+newCommission(o),0)
  const missingRateTypes=Array.from(new Set(applyRows.filter((o:any)=>o.status!=='cancelled'&&!rateByType.has(o.order_type)).map((o:any)=>o.order_type||'(no type)')))
  async function applyRates(){
    if(!applyChanged.length){setMsg('Every order from this date already uses the current rates.');return}
    const label=new Date(applyFrom+'T00:00:00').toLocaleDateString('en-MY',{day:'numeric',month:'long',year:'numeric'})
    if(!window.confirm(`Recalculate florist commission for ${applyChanged.length} orders dated from ${label} using the current rates?\n\nTotal commission changes from RM ${amount2(applyBefore)} to RM ${amount2(applyAfter)}. Orders before this date are not changed.`))return
    setApplying(true);setMsg('')
    let failed=0
    for(let i=0;i<applyChanged.length;i+=20){
      const batch=applyChanged.slice(i,i+20)
      const results=await Promise.all(batch.map((o:any)=>db.from('orders').update({florist_commission_rate:o.status==='cancelled'?(o.florist_commission_rate??0):(rateByType.get(o.order_type)??0),florist_commission_amount:newCommission(o)}).eq('id',o.id)))
      failed+=results.filter(r=>r.error).length
    }
    setApplying(false)
    setMsg(failed?`Updated ${applyChanged.length-failed} orders. ${failed} could not be updated — try again.`:`Commission recalculated for ${applyChanged.length} orders from ${label}.`)
    load()
  }

  // ── Commission per florist and product for the selected month ──
  const floristBreakdown=useMemo(()=>{
    const map=new Map<string,{florist:string;items:Map<string,{orders:number;quantity:number;sales:number;commission:number}>}>()
    for(const o of commissionRows){
      if((o.order_date||'').slice(0,7)!==commissionMonth)continue
      const florist=o.florist_name||'Unassigned'
      const item=o.order_type==='Others'&&o.other_item_type?`Others · ${o.other_item_type}`:(o.order_type||'Others')
      const f=map.get(florist)||{florist,items:new Map()}
      const x=f.items.get(item)||{orders:0,quantity:0,sales:0,commission:0}
      x.orders++;x.quantity+=Number(o.quantity||1);x.sales+=Number(o.amount||0);x.commission+=commissionFor(o)
      f.items.set(item,x);map.set(florist,f)
    }
    return Array.from(map.values()).map(f=>{const items=Array.from(f.items.entries()).map(([item,x])=>({item,...x})).sort((a,b)=>b.commission-a.commission);return {florist:f.florist,items,orders:items.reduce((n,x)=>n+x.orders,0),sales:items.reduce((n,x)=>n+x.sales,0),commission:items.reduce((n,x)=>n+x.commission,0)}}).sort((a,b)=>b.commission-a.commission)
  },[commissionRows,commissionMonth,rates])

  async function add(){
    setMsg('')
    const value=name.trim()
    if(!value){setMsg('Please enter a florist name.');return}
    const {error}=await db.from('florists').insert({name:value,phone:phone.trim()||null,active:true})
    if(error)setMsg(error.message)
    else{setName('');setPhone('');setMsg('Florist added successfully.');load()}
  }
  function startEdit(x:any){setEditingId(x.id);setEditingName(x.name);setEditingPhone(x.phone||'');setMsg('')}
  function cancelEdit(){setEditingId(null);setEditingName('');setEditingPhone('')}
  async function saveEdit(){
    const value=editingName.trim()
    if(!editingId||!value){setMsg('Please enter a florist name.');return}
    const {error}=await db.from('florists').update({name:value,phone:editingPhone.trim()||null}).eq('id',editingId)
    if(error)setMsg(error.message)
    else{cancelEdit();setMsg('Florist name updated successfully.');load()}
  }
  async function toggle(id:string,active:boolean){
    const {error}=await db.from('florists').update({active:!active}).eq('id',id)
    if(error)setMsg(error.message); else load()
  }
  async function remove(x:any){
    if(!window.confirm(`Delete florist "${x.name}"? This cannot be undone.`))return
    const {error}=await db.from('florists').delete().eq('id',x.id)
    if(error)setMsg(error.message)
    else{setMsg('Florist deleted.');load()}
  }

  return <Shell active="Florist Portal">
    <div className="top pageBanner"><BannerMedia focus="center 45%"/>
      <div><span className="eyebrow">MONET GARDEN · TEAM</span><div className="title">Florist Portal</div><div className="sub">Florist register, commission rates and monthly commission.</div></div>
      <div className="bannerActions"><Link className="btn bannerAside" href="/">← Dashboard</Link></div>
    </div>
    {msg&&<div className="msg">{msg}</div>}
    <div className="card">
      <div className="sectionHead floristRegisterHeading"><div><h2>Florist Register</h2><div className="sub">Register, edit and manage florist contact details.</div></div></div>
      <form className="registerForm" onSubmit={e=>{e.preventDefault();void add()}}>
        <div className="form">
          <div className="field"><label>Florist Name</label><input value={name} onChange={e=>setName(e.target.value)} required placeholder="Enter florist name"/></div>
          <div className="field"><label>Phone</label><input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="Contact number"/></div>
        </div>
        <div className="modalActions"><button className="primary" type="submit">Register Florist</button></div>
      </form>
      <table className="table">
        <thead><tr><th>Florist Name</th><th>HP Number</th><th>Status</th><th style={{textAlign:'right'}}>Actions</th></tr></thead>
        <tbody>
          {rows.map(x=><tr key={x.id}>
            <td>{editingId===x.id?<input autoFocus value={editingName} onChange={e=>setEditingName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')saveEdit();if(e.key==='Escape')cancelEdit()}} style={{width:'100%',padding:8,border:'1px solid #dfe1e5',borderRadius:8}}/>:x.name}</td>
            <td>{editingId===x.id?<input value={editingPhone} onChange={e=>setEditingPhone(e.target.value)} placeholder="HP Number" style={{width:'100%',padding:8,border:'1px solid #dfe1e5',borderRadius:8}}/>:(x.phone||'—')}</td>
            <td>{x.active?'Active':'Inactive'}</td>
            <td style={{textAlign:'right'}}>
              {editingId===x.id
                ? <div className="rowActions"><button className="primary" onClick={saveEdit}>Save</button><button className="btn" onClick={cancelEdit}>Cancel</button></div>
                : <div className="rowActions"><button className="btn" onClick={()=>startEdit(x)}>Edit</button><button className="btn" onClick={()=>toggle(x.id,x.active)}>{x.active?'Deactivate':'Activate'}</button><button className="danger" onClick={()=>remove(x)}>Delete</button></div>}
            </td>
          </tr>)}
          {!rows.length&&<tr><td colSpan={4} className="sub">No florists registered yet.</td></tr>}
        </tbody>
      </table>
    </div>
    <section className="card section">
      <div className="sectionHead"><div><h2>Commission Rate by Flower Type</h2><div className="sub">Set a percentage for each order type. Commission is calculated from the order amount and saved with the order. {isAdmin?'Administrator can update these rates.':'Only Admin can update these rates.'} Existing orders keep their saved commission snapshot.</div>{latestRateUpdate&&<div className="rateLastUpdated">Latest rate update · {new Date(latestRateUpdate).toLocaleString('en-MY',{dateStyle:'medium',timeStyle:'short'})}</div>}</div>{isAdmin&&<button className="primary" onClick={saveRates} disabled={savingRates}>{savingRates?'Saving…':'Save Commission Rates'}</button>}</div>
      <div className="form">{rates.map((r:any)=><div className="field" key={r.order_type}><label>{r.order_type} (%)</label><input type="number" min="0" max="100" step="0.01" value={r.commission_rate} disabled={!isAdmin} onChange={e=>updateRate(r.order_type,e.target.value)}/></div>)}</div>
    </section>
    <section className="card section floristMonthlyCommission">
      <div className="sectionHead"><div><span className="eyebrow">MONTHLY PAYOUT</span><h2>Florist Commission by Item Type</h2><div className="sub">Commission follows each order's product type and saved/effective percentage. Cancelled orders are excluded.</div></div><label className="monthSelectWrap"><span>Commission Month</span><select className="monthSelect" value={commissionMonth} onChange={e=>setCommissionMonth(e.target.value)}>{commissionMonthOptions.map(m=><option key={m} value={m}>{new Date(m+'-01T00:00:00').toLocaleDateString('en-MY',{month:'long',year:'numeric'})}</option>)}</select></label></div>
      <div className="floristMonthCommissionKpis"><div><small>Month</small><strong>{commissionMonthLabel}</strong></div><div><small>Eligible Orders</small><strong>{monthCommissionOrders}</strong></div><div><small>Sales Amount</small><strong>RM {amount2(monthCommissionSales)}</strong></div><div className="primary"><small>Total Florist Commission</small><strong>RM {amount2(monthCommissionTotal)}</strong></div></div>
      <div className="tableWrap"><table className="table"><thead><tr><th>Product / Order Type</th><th>Orders</th><th>Quantity</th><th>Sales (RM)</th><th>Effective Rate</th><th>Commission (RM)</th></tr></thead><tbody>{commissionByType.map(x=><tr key={x.item}><td><strong>{x.item}</strong></td><td>{x.orders}</td><td>{x.quantity}</td><td>{amount2(x.sales)}</td><td>{x.rate.toFixed(2)}%</td><td><strong className="redText">RM {amount2(x.commission)}</strong></td></tr>)}{!commissionByType.length&&<tr><td colSpan={6}><div className="emptyState">No commission-eligible florist orders for {commissionMonthLabel}.</div></td></tr>}</tbody></table></div>
    </section>
    <section className="card section floristCommissionByFlorist">
      <div className="sectionHead"><div><span className="eyebrow">PAYOUT BY FLORIST</span><h2>Commission per Florist · {commissionMonthLabel}</h2><div className="sub">Each florist's orders for the month, split by product, using each order's saved commission. Change the month in the section above.</div></div></div>
      {floristBreakdown.map(f=><div className="floristPayout" key={f.florist}>
        <div className="floristPayoutHead"><strong>{f.florist}</strong><span>{f.orders} {f.orders===1?'order':'orders'} · Sales RM {amount2(f.sales)}</span><b>RM {amount2(f.commission)}</b></div>
        <div className="tableWrap"><table className="table"><thead><tr><th>Product</th><th>Orders</th><th>Quantity</th><th>Sales (RM)</th><th>Rate</th><th>Commission (RM)</th></tr></thead><tbody>{f.items.map(x=><tr key={x.item}><td>{x.item}</td><td>{x.orders}</td><td>{x.quantity}</td><td>{amount2(x.sales)}</td><td>{x.sales>0?(x.commission/x.sales*100).toFixed(1):'0.0'}%</td><td><strong>RM {amount2(x.commission)}</strong></td></tr>)}</tbody></table></div>
      </div>)}
      {!floristBreakdown.length&&<div className="emptyState">No florist orders for {commissionMonthLabel}.</div>}
    </section>
    {isAdmin&&<section className="card section applyRatesCard">
      <div className="sectionHead"><div><span className="eyebrow">RECALCULATE</span><h2>Apply Current Rates to Orders</h2><div className="sub">Use this after setting the rates above, so orders already entered from a chosen date get commission by product type. Orders before the date are not touched.</div></div></div>
      <div className="applyRatesRow">
        <label className="field"><span>Orders Dated From</span><input type="date" value={applyFrom} onChange={e=>setApplyFrom(e.target.value)}/></label>
        <div className="applyRatesFigures"><div><small>Orders from this date</small><strong>{applyRows.length}</strong></div><div><small>Will Change</small><strong>{applyChanged.length}</strong></div><div><small>Commission Now</small><strong>RM {amount2(applyBefore)}</strong></div><div className="primary"><small>After Recalculation</small><strong>RM {amount2(applyAfter)}</strong></div></div>
        <button className="primary" onClick={applyRates} disabled={applying||!applyChanged.length}>{applying?'Recalculating…':applyChanged.length?`Recalculate ${applyChanged.length} orders`:'Already up to date'}</button>
      </div>
      {missingRateTypes.length>0&&<div className="loginError" role="alert">No rate is set for: {missingRateTypes.join(', ')}. These orders will get RM 0 commission until you add a rate.</div>}
    </section>}
  </Shell>
}
