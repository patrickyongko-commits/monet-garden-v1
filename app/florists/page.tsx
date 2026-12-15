'use client'
import Image from 'next/image'
import Link from 'next/link'
import {useEffect,useState} from 'react'
import {supabase} from '@/lib/supabase'
import Shell from '@/components/Shell'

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

  async function load(){
    const {data:{user}}=await db.auth.getUser()
    const {data:profile}=user?await db.from('profiles').select('role').eq('id',user.id).maybeSingle():{data:null}
    setIsAdmin(profile?.role==='admin')
    const [{data,error},{data:rateData},{data:orders}]=await Promise.all([
      db.from('florists').select('*').order('name'),
      db.from('florist_commission_rates').select('*').order('order_type'),
      db.from('orders').select('id,created_at,florist_name,order_type,other_item_type,quantity,amount,status,florist_commission_rate,florist_commission_amount').is('deleted_at',null)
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
      <Link className="btn" href="/">← Back</Link>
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
                ? <div style={{display:'inline-flex',gap:7}}><button className="primary" onClick={saveEdit}>Save</button><button onClick={cancelEdit}>Cancel</button></div>
                : <div style={{display:'inline-flex',gap:7}}><button onClick={()=>startEdit(x)}>Edit</button><button onClick={()=>toggle(x.id,x.active)}>{x.active?'Deactivate':'Activate'}</button><button className="danger" onClick={()=>remove(x)}>Delete</button></div>}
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
    <section className="card section"><div className="sectionHead"><div><h2>Florist Commission Summary</h2><div className="sub">Summary of non-cancelled orders by florist. Orders created after a rate update use that effective rate if a commission snapshot is missing; older history is not recalculated.</div></div></div><div className="tableWrap"><table className="table"><thead><tr><th>Florist</th><th>Orders</th><th>Sales</th><th>Commission</th></tr></thead><tbody>{commissionByFlorist.map((x:any)=><tr key={x.id}><td><strong>{x.name}</strong></td><td>{x.orders}</td><td>RM {x.sales.toFixed(2)}</td><td><strong>RM {x.commission.toFixed(2)}</strong></td></tr>)}</tbody></table></div></section>
  </Shell>
}
