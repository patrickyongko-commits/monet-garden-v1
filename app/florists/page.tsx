'use client'
import {amount2,formatRM} from '@/lib/format'
import Image from 'next/image'
import Link from 'next/link'
import {useEffect,useMemo,useState} from 'react'
import {supabase} from '@/lib/supabase'
import Shell from '@/components/Shell'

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
  const [savingRates,setSavingRates]=useState(false)
  const [isAdmin,setIsAdmin]=useState(false)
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
    <div className="top">
      <div><div className="title">Florist Portal</div><div className="sub">Register and manage florist names</div></div>
      <Link className="btn" href="/">← Dashboard</Link>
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
      <div className="sectionHead"><div><span className="eyebrow">MONTHLY PAYOUT</span><h2>Florist Commission by Item Type</h2><div className="sub">Commission follows each order's product type and saved/effective percentage. Cancelled orders are excluded.</div></div><label className="monthSelectWrap"><span>Commission month</span><select className="monthSelect" value={commissionMonth} onChange={e=>setCommissionMonth(e.target.value)}>{commissionMonthOptions.map(m=><option key={m} value={m}>{new Date(m+'-01T00:00:00').toLocaleDateString('en-MY',{month:'long',year:'numeric'})}</option>)}</select></label></div>
      <div className="floristMonthCommissionKpis"><div><small>Month</small><strong>{commissionMonthLabel}</strong></div><div><small>Eligible Orders</small><strong>{monthCommissionOrders}</strong></div><div><small>Sales Amount</small><strong>RM {amount2(monthCommissionSales)}</strong></div><div className="primary"><small>Total Florist Commission</small><strong>RM {amount2(monthCommissionTotal)}</strong></div></div>
      <div className="tableWrap"><table className="table"><thead><tr><th>Product / Order Type</th><th>Orders</th><th>Quantity</th><th>Sales (RM)</th><th>Effective Rate</th><th>Commission (RM)</th></tr></thead><tbody>{commissionByType.map(x=><tr key={x.item}><td><strong>{x.item}</strong></td><td>{x.orders}</td><td>{x.quantity}</td><td>{amount2(x.sales)}</td><td>{x.rate.toFixed(2)}%</td><td><strong className="redText">RM {amount2(x.commission)}</strong></td></tr>)}{!commissionByType.length&&<tr><td colSpan={6}><div className="emptyState">No commission-eligible florist orders for {commissionMonthLabel}.</div></td></tr>}</tbody></table></div>
    </section>
    <section className="card section"><div className="sectionHead"><div><h2>Florist Commission Summary</h2><div className="sub">Summary of non-cancelled orders by florist. Orders created after a rate update use that effective rate if a commission snapshot is missing; older history is not recalculated.</div></div></div><div className="tableWrap"><table className="table"><thead><tr><th>Florist</th><th>Orders</th><th>Sales</th><th>Commission</th></tr></thead><tbody>{commissionByFlorist.map((x:any)=><tr key={x.id}><td><strong>{x.name}</strong></td><td>{x.orders}</td><td>RM {amount2(x.sales)}</td><td><strong>RM {amount2(x.commission)}</strong></td></tr>)}</tbody></table></div></section>
  </Shell>
}
