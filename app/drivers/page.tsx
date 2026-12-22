'use client'
import {withLetterhead} from '@/lib/letterhead'
import {amount2,formatRM} from '@/lib/format'
import Link from 'next/link'
import {useEffect,useMemo,useState} from 'react'
import Shell from '@/components/Shell'
import {isWholesale,isLocalRetail} from '@/lib/delivery'
import PeriodPicker,{defaultPeriod,periodLabel} from '@/components/PeriodPicker'
import BannerMedia from '@/components/BannerMedia'
import {useConfirm} from '@/components/ConfirmDialog'
import {supabase} from '@/lib/supabase'
import * as XLSX from 'xlsx'

const db=supabase
const money=(n:number)=>`RM ${amount2(Number(n||0))}`
type Driver={id:string;driver_name:string;phone?:string|null;remarks?:string|null;is_active:boolean}
type Delivery={id:string;driver_id?:string|null;order_date:string;sales_area:string;location:string;sales_amount:number;commission:number;delivery_quantity:number;status:string;items?:string|null;customer?:{customer_name?:string;phone?:string};driver?:{driver_name?:string}}

export default function DriversPortal(){
 const [drivers,setDrivers]=useState<Driver[]>([])
 const [deliveries,setDeliveries]=useState<Delivery[]>([])
 const [loading,setLoading]=useState(true)
 const [saving,setSaving]=useState(false)
 const [message,setMessage]=useState('')
 const [from,setFrom]=useState(()=>defaultPeriod()[0])
 const [to,setTo]=useState(()=>defaultPeriod()[1])
 const [editingId,setEditingId]=useState<string|null>(null)
 const [form,setForm]=useState({driver_name:'',phone:'',remarks:''})
 const [selectedDriver,setSelectedDriver]=useState<string>('all')
 const [localCommissionDefault,setLocalCommissionDefault]=useState(15)
 const [outstationCommissionPerBox,setOutstationCommissionPerBox]=useState(15),[commissionSettingsUpdatedAt,setCommissionSettingsUpdatedAt]=useState<string|null>(null)
 const {confirmChange,dialog}=useConfirm()
 async function load(){
  setLoading(true)
  const [{data:d,error:dError},{data:o,error:oError},{data:settings}]=await Promise.all([
   db.from('drivers').select('*').order('driver_name'),
   db.from('wholesale_orders').select('*, customer:wholesale_customers(customer_name,phone), driver:drivers(driver_name)').is('deleted_at',null).order('order_date',{ascending:false}),
   db.from('delivery_settings').select('*').eq('id',1).maybeSingle()
  ])
  if(dError)setMessage(dError.message)
  if(oError)setMessage(oError.message)
  setDrivers((d||[]) as Driver[])
  setDeliveries((o||[]) as Delivery[])
  if(settings){setLocalCommissionDefault(Number(settings.local_commission_per_trip??15));setOutstationCommissionPerBox(Number(settings.outstation_commission_per_box??15));setCommissionSettingsUpdatedAt(settings.updated_at||null)}
  setLoading(false)
 }
 useEffect(()=>{load()},[])
 function reset(){setEditingId(null);setForm({driver_name:'',phone:'',remarks:''})}
 async function saveCommissionSettings(){
  setSaving(true);setMessage('')
  const localRate=Number(localCommissionDefault),outRate=Number(outstationCommissionPerBox)
  if(!Number.isFinite(localRate)||localRate<0||!Number.isFinite(outRate)||outRate<0){setMessage('Enter valid non-negative commission amounts.');setSaving(false);return}
  const {error}=await db.from('delivery_settings').upsert({id:1,local_commission_per_trip:localRate,outstation_commission_per_box:outRate,updated_at:new Date().toISOString()})
  if(error)setMessage(error.message);else {setCommissionSettingsUpdatedAt(new Date().toISOString());setMessage('Driver commission defaults updated. These are fixed RM amounts per trip/box. Existing delivery records are unchanged.')}
  setSaving(false)
 }
 async function saveDriver(e:any){
  e.preventDefault();setSaving(true);setMessage('')
  const payload={driver_name:form.driver_name.trim(),phone:form.phone.trim()||null,remarks:form.remarks.trim()||null}
  const result=editingId?await db.from('drivers').update(payload).eq('id',editingId):await db.from('drivers').insert({...payload,default_commission_rate:0,is_active:true})
  if(result.error)setMessage(result.error.message)
  else{setMessage(editingId?'Driver details updated.':'Driver registered.');reset();await load()}
  setSaving(false)
 }
 function editDriver(d:Driver){setEditingId(d.id);setForm({driver_name:d.driver_name,phone:d.phone||'',remarks:d.remarks||''});window.scrollTo({top:0,behavior:'smooth'})}
 async function deleteDriver(d:Driver){
  if(!window.confirm(`Delete driver "${d.driver_name}" from the active register? Existing delivery records and commission history will be retained.`))return;
  setSaving(true);setMessage('');
  const {error}=await db.from('drivers').update({is_active:false}).eq('id',d.id);
  if(error)setMessage(error.message);else{if(editingId===d.id)reset();setMessage('Driver removed from the active register. Historical deliveries are preserved.');await load()}
  setSaving(false);
 }
 async function toggleDriver(d:Driver){
  if(!await confirmChange(d.driver_name,[{label:'Driver Status',from:d.is_active?'Active':'Inactive',to:d.is_active?'Inactive':'Active'}]))return
  const {error}=await db.from('drivers').update({is_active:!d.is_active}).eq('id',d.id)
  if(error)setMessage(error.message);else{setMessage(d.is_active?'Driver marked inactive.':'Driver activated.');load()}
 }
 const filtered=useMemo(()=>deliveries.filter(o=>(!from||o.order_date>=from)&&(!to||o.order_date<=to)&&o.status!=='cancelled'),[deliveries,from,to])
 const commissionRows=useMemo(()=>drivers.map(d=>{
  const own=filtered.filter(o=>(o as any).driver_id===d.id)
  return {id:d.id,name:d.driver_name,phone:d.phone||'',localTrips:own.filter(o=>isLocalRetail(o)).length,outstationOrders:own.filter(o=>isWholesale(o)).length,boxes:own.filter(o=>isWholesale(o)).reduce((n,o)=>n+Number(o.delivery_quantity||0),0),sales:own.filter(o=>isWholesale(o)).reduce((n,o)=>n+Number(o.sales_amount||0),0),commission:own.reduce((n,o)=>n+Number(o.commission||0),0)}
 }),[drivers,filtered])
 const detailRows=filtered.filter(o=>selectedDriver==='all'||(o as any).driver_id===selectedDriver)
 const totalCommission=filtered.reduce((n,o)=>n+Number(o.commission||0),0)
 const unassignedDeliveries=filtered.filter(o=>!o.driver_id)
 const unassignedCommission=unassignedDeliveries.reduce((n,o)=>n+Number(o.commission||0),0)
 const monthlyCommissionHistory=useMemo(()=>{const map=new Map<string,{commission:number;records:number}>();const now=new Date();const keys:string[]=[];for(let offset=5;offset>=0;offset--){const d=new Date(now.getFullYear(),now.getMonth()-offset,1);keys.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`)}for(const o of deliveries){if(o.status==='cancelled')continue;const month=(o.order_date||'').slice(0,7);if(!keys.includes(month))continue;const row=map.get(month)||{commission:0,records:0};row.commission+=Number(o.commission||0);row.records++;map.set(month,row)}return keys.map(month=>({month,...(map.get(month)||{commission:0,records:0})}))},[deliveries])
 const maxMonthlyCommission=Math.max(...monthlyCommissionHistory.map(x=>x.commission),1)
 const monthName=(value:string)=>{const [y,m]=value.split('-');return new Date(Number(y),Number(m)-1,1).toLocaleDateString('en-MY',{month:'short',year:'2-digit'})}
 function exportReport(){
  const wb=XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(commissionRows.map(x=>({Driver:x.name,Phone:x.phone,'Local Trips':x.localTrips,'Wholesale Deliveries':x.outstationOrders,'Wholesale Boxes':x.boxes,'Wholesale Sales (RM)':x.sales,'Commission (RM)':x.commission}))), 'Commission Summary')
  XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(detailRows.map(o=>({Date:o.order_date,Driver:o.driver?.driver_name||'',Customer:o.customer?.customer_name||'',Phone:o.customer?.phone||'',Type:(o.sales_area==='outstation'?'Outstation Wholesale':isWholesale(o)?'Local Wholesale':'Local Retail'),Area:o.location,Items:o.items||'',Boxes:isWholesale(o)?o.delivery_quantity:'','Sales (RM)':Number(o.sales_amount||0),'Commission (RM)':Number(o.commission||0),Status:o.status}))), 'Commission Details')
  XLSX.writeFile(wb,'MONET_GARDEN_Driver_Commission.xlsx')
 }
 function printReport(){
  const rows=commissionRows.map(x=>`<tr><td>${x.name}</td><td>${x.localTrips}</td><td>${x.outstationOrders}</td><td>${x.boxes}</td><td>${money(x.sales)}</td><td>${money(x.commission)}</td></tr>`).join('')
  const w=window.open('','_blank','width=1100,height=760');if(!w)return
  w.document.write(withLetterhead(`<!doctype html><html><head><title>MONET GARDEN · Driver Commission Summary</title><style>body{font-family:Arial;padding:24px;color:#222}h1{font-size:20px}table{width:100%;border-collapse:collapse;margin-top:20px}td,th{border:1px solid #ccc;padding:8px;text-align:left}th{background:#f3f3f3}.total{margin-top:18px;text-align:right;font-size:17px;font-weight:bold}</style></head><body><h1>Monet Garden · Driver Commission Summary</h1><p>Period: ${from||'All'} to ${to||'All'} · Cancelled records excluded</p><table><thead><tr><th>Driver</th><th>Local Trips</th><th>Wholesale Deliveries</th><th>Boxes</th><th>Wholesale Sales</th><th>Commission</th></tr></thead><tbody>${rows||'<tr><td colspan="6">No records</td></tr>'}</tbody></table><div class="total">TOTAL COMMISSION: ${money(totalCommission)}</div></body></html>`,`Driver Commission Summary`))
  w.document.close();w.focus();setTimeout(()=>w.print(),300)
 }
 const [payoutDriver,setPayoutDriver]=useState('all')
 const driverPayout=useMemo(()=>{const map=new Map<string,{id:string;name:string;items:Map<string,{type:string;area:string;records:number;boxes:number;sales:number;commission:number}>}>();for(const o of filtered){const id=o.driver_id||'unassigned';const name=o.driver?.driver_name||(id==='unassigned'?'Unassigned':(drivers.find(d=>d.id===id)?.driver_name||'Driver'));const g=map.get(id)||{id,name,items:new Map()};const area=String(o.location||'Others').trim()||'Others';const kind=isWholesale(o)?'outstation':isWholesale(o)?'localWholesale':'local';const key=kind+'|'+area.toUpperCase();const x=g.items.get(key)||{type:kind,area,records:0,boxes:0,sales:0,commission:0};x.records++;if(kind!=='local'){x.boxes+=Number(o.delivery_quantity||0);x.sales+=Number(o.sales_amount||0)}x.commission+=Number(o.commission||0);g.items.set(key,x);map.set(id,g)}return [...map.values()].map(g=>{const items=[...g.items.values()].sort((a,b)=>a.type.localeCompare(b.type)||b.commission-a.commission);return {id:g.id,name:g.name,items,records:items.reduce((n,x)=>n+x.records,0),local:items.filter(x=>x.type==='local').reduce((n,x)=>n+x.records,0),outstation:items.filter(x=>x.type!=='local').reduce((n,x)=>n+x.records,0),boxes:items.reduce((n,x)=>n+x.boxes,0),commission:items.reduce((n,x)=>n+x.commission,0)}}).sort((a,b)=>b.commission-a.commission)},[filtered,drivers])
 const driverPayoutShown=driverPayout.filter(d=>payoutDriver==='all'||d.id===payoutDriver)
 function printDriverPayout(){
  const esc=(v:any)=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c] as string))
  const who=payoutDriver==='all'?'All Drivers':(drivers.find(d=>d.id===payoutDriver)?.driver_name||'Driver')
  const title=`Driver Commission · ${who} · ${periodLabel(from,to)}`
  const total=driverPayoutShown.reduce((n,d)=>n+d.commission,0)
  const blocks=driverPayoutShown.map(d=>`<h2>${esc(d.name)} <span>${d.local} local retail · ${d.outstation} wholesale · ${d.boxes} boxes · Commission ${money(d.commission)}</span></h2><table><thead><tr><th>Type</th><th>Area</th><th>Deliveries</th><th>Boxes</th><th>Wholesale Sales</th><th>Commission</th></tr></thead><tbody>${d.items.map(x=>`<tr><td>${(x.type==='local'?'Local Retail':x.type==='localWholesale'?'Local Wholesale':'Outstation Wholesale')}</td><td>${esc(x.area)}</td><td>${x.records}</td><td>${x.type!=='local'?x.boxes:'—'}</td><td>${x.type!=='local'?money(x.sales):'—'}</td><td>${money(x.commission)}</td></tr>`).join('')}</tbody></table>`).join('')
  const w=window.open('','_blank','width=1000,height=760');if(!w)return
  w.document.write(withLetterhead(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:Arial,sans-serif;color:#222;padding:24px}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 8px}h2 span{font-weight:normal;color:#666;font-size:12px;margin-left:8px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ddd;padding:7px 9px;text-align:left;font-size:12px}th{background:#f6f0f1}.total{margin-top:20px;text-align:right;font-size:16px;font-weight:bold}.sign{display:flex;gap:40px;margin-top:48px}.sign div{flex:1;border-top:1px solid #999;padding-top:6px;font-size:12px;color:#555}</style></head><body><h1>${esc(title)}</h1><p style="color:#666;font-size:12px;margin:0">Commission from each delivery's saved amount. Cancelled deliveries excluded.</p>${blocks}<div class="total">Total Commission Payable: ${money(total)}</div><div class="sign"><div>Prepared by</div><div>Received by (Driver)</div></div></body></html>`,title))
  w.document.close();w.focus();setTimeout(()=>w.print(),400)
 }
 return <Shell active="Driver Portal">
  <header className="top pageBanner"><BannerMedia focus="center 60%" page="drivers"/><div><div className="title">Driver Portal</div><div className="sub">Driver register, deliveries and commission.</div></div><div className="bannerActions"><Link className="btn bannerAside" href="/">← Dashboard</Link></div></header>
  {message&&<div className="msg">{message}</div>}
  <section className="section card">
   <div className="sectionHead"><div><h2>{editingId?'Edit Driver':'Driver Register'}</h2><div className="sub">Maintain driver contact details. Inactive drivers remain in historical delivery reports.</div></div></div>
   <form className="registerForm" onSubmit={saveDriver}><div className="form">
    <div className="field"><label>Driver Name</label><input value={form.driver_name} onChange={e=>setForm({...form,driver_name:e.target.value})} required placeholder="Enter driver name"/></div>
    <div className="field"><label>Phone</label><input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="Contact number"/></div>
    <div className="field full"><label>Remarks</label><input value={form.remarks} onChange={e=>setForm({...form,remarks:e.target.value})} placeholder="Optional notes"/></div>
   </div><div className="modalActions">{editingId&&<button type="button" className="btn" onClick={reset}>Cancel Edit</button>}<button className="primary" disabled={saving}>{saving?'Saving…':editingId?'Save Driver':'Register Driver'}</button></div></form>
   <div className="tableWrap"><table className="table"><thead><tr><th>Driver</th><th>Phone</th><th>Remarks</th><th>Status</th><th>Actions</th></tr></thead><tbody>{drivers.map(d=><tr key={d.id}><td><strong>{d.driver_name}</strong></td><td>{d.phone||'—'}</td><td>{d.remarks||'—'}</td><td>{d.is_active?'Active':'Inactive'}</td><td><div className="rowActions"><button className="btn" onClick={()=>editDriver(d)}>Edit</button><button className="btn" onClick={()=>toggleDriver(d)}>{d.is_active?'Deactivate':'Activate'}</button><button className="danger" onClick={()=>deleteDriver(d)} disabled={saving||!d.is_active}>Delete</button></div></td></tr>)}{!drivers.length&&<tr><td colSpan={5}>No drivers registered.</td></tr>}</tbody></table></div>
  </section>
  <section className="section card"><div className="sectionHead"><div><h2>Commission Settings</h2><div className="sub">Set the default fixed commission for new delivery records. Existing records retain the commission saved when they were created.</div>{commissionSettingsUpdatedAt&&<div className="rateLastUpdated">Last saved · {new Date(commissionSettingsUpdatedAt).toLocaleString('en-MY',{dateStyle:'medium',timeStyle:'short'})}</div>}</div><button className="primary" onClick={saveCommissionSettings} disabled={saving}>{saving?'Saving…':'Save Commission Settings'}</button></div><div className="form"><div className="field"><label>Local Commission / Trip (RM)</label><input type="number" min="0" step="0.01" value={localCommissionDefault} onChange={e=>setLocalCommissionDefault(Number(e.target.value))}/></div><div className="field"><label>Wholesale Commission / Box (RM)</label><input type="number" min="0" step="0.01" value={outstationCommissionPerBox} onChange={e=>setOutstationCommissionPerBox(Number(e.target.value))}/></div></div></section>
  <section className="section card driverMonthlyCommission">
   <div className="sectionHead"><div><h2>Monthly Driver Commission · Last 6 Months</h2><div className="sub">Saved commissions across all delivery records. Cancelled deliveries are excluded.</div></div><strong className="redText">RM {amount2(monthlyCommissionHistory.reduce((n,x)=>n+x.commission,0))}</strong></div>
   <div className="driverCommissionTrend">{monthlyCommissionHistory.map(row=><div className="driverCommissionMonth" key={row.month}><strong>RM {row.commission.toFixed(0)}</strong><div className="driverCommissionTrack"><i style={{height:`${row.commission?Math.max(5,(row.commission/maxMonthlyCommission)*100):0}%`}}/></div><span>{monthName(row.month)}</span><small>{row.records} records</small></div>)}</div>
  </section>
  <section className="section card">
   <div className="sectionHead"><div><h2>Driver Commission Summary</h2><div className="sub">Summary is based on saved local and outstation delivery commissions. Cancelled deliveries are excluded.</div></div><div className="miniActions"><button className="btn" onClick={printReport}>Print / PDF</button><button className="primary" onClick={exportReport}>Export Excel</button></div></div>
   <div className="report-filters"><PeriodPicker dates={deliveries.map(d=>d.order_date)} from={from} to={to} onChange={(a,b)=>{setFrom(a);setTo(b)}} allowAll label="Period" id="driver-period"/></div>
   <div className="reportSummary"><div><span className="sub">Total Drivers</span><b>{drivers.filter(d=>d.is_active).length}</b></div><div><span className="sub">Delivery Records</span><b>{filtered.length}</b></div><div><span className="sub">Total Commission</span><b className="redText">{money(totalCommission)}</b></div></div>
   <div className="tableWrap"><table className="table"><thead><tr><th>Driver</th><th>Local Trips</th><th>Wholesale Deliveries</th><th>Boxes</th><th>Wholesale Sales</th><th>Commission</th></tr></thead><tbody>{commissionRows.map(x=><tr key={x.id}><td><button className="linkButton" onClick={()=>setSelectedDriver(x.id)}>{x.name}</button></td><td>{x.localTrips}</td><td>{x.outstationOrders}</td><td>{x.boxes}</td><td>{money(x.sales)}</td><td><strong>{money(x.commission)}</strong></td></tr>)}</tbody></table></div>
  </section>
  <section className="section card unassignedDriverRecords">
   <div className="sectionHead"><div><h2>Unassigned Delivery Records</h2><div className="sub">Delivery records without a selected driver. These commissions are included in the total but cannot be attributed to an individual driver.</div></div><div className="unassignedKpis"><strong>{unassignedDeliveries.length} records</strong><b>{money(unassignedCommission)}</b></div></div>
   <div className="tableWrap"><table className="table"><thead><tr><th>Date</th><th>Customer</th><th>Type</th><th>Area</th><th>Sales</th><th>Commission</th></tr></thead><tbody>{unassignedDeliveries.map(o=><tr key={o.id}><td>{o.order_date}</td><td>{o.customer?.customer_name||'—'}</td><td>{(o.sales_area==='outstation'?'Outstation Wholesale':isWholesale(o)?'Local Wholesale':'Local Retail')}</td><td>{o.location}</td><td>{money(o.sales_amount)}</td><td><strong>{money(o.commission)}</strong></td></tr>)}{!unassignedDeliveries.length&&<tr><td colSpan={6}>No unassigned delivery records for this period.</td></tr>}</tbody></table></div>
  </section>
  <section className="card section floristCommissionByFlorist driverPayout">
   <div className="sectionHead"><div><h2>Commission per Driver · {periodLabel(from,to)}</h2><div className="sub">Each driver's deliveries for the period, split by type and area, using each delivery's saved commission.</div></div>
    <div className="payoutFilters"><PeriodPicker from={from} to={to} onChange={(a,b)=>{setFrom(a);setTo(b)}} allowAll label="Period"/><label className="field"><span>Driver</span><select value={payoutDriver} onChange={e=>setPayoutDriver(e.target.value)}><option value="all">All Drivers</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.driver_name}</option>)}</select></label><button className="btn" onClick={printDriverPayout} disabled={!driverPayoutShown.length}>Print / PDF</button></div></div>
   <div className="payoutSummary"><div><span>{payoutDriver==='all'?'Drivers':'Driver'}</span><b>{payoutDriver==='all'?driverPayoutShown.length:(drivers.find(d=>d.id===payoutDriver)?.driver_name||'—')}</b></div><div><span>Deliveries</span><b>{driverPayoutShown.reduce((n,d)=>n+d.records,0)}</b></div><div><span>Wholesale Boxes</span><b>{driverPayoutShown.reduce((n,d)=>n+d.boxes,0)}</b></div><div className="isTotal"><span>Commission Payable</span><b>{money(driverPayoutShown.reduce((n,d)=>n+d.commission,0))}</b></div></div>
   {driverPayoutShown.map(d=><div className="floristPayout" key={d.id}>
    <div className="floristPayoutHead"><strong>{d.name}</strong><span>{d.local} local retail · {d.outstation} wholesale · {d.boxes} {d.boxes===1?'box':'boxes'}</span><b>{money(d.commission)}</b></div>
    <div className="tableWrap"><table className="table"><thead><tr><th>Type</th><th>Area</th><th>Deliveries</th><th>Boxes</th><th>Wholesale Sales</th><th>Commission</th></tr></thead><tbody>{d.items.map(x=><tr key={x.type+x.area}><td>{(x.type==='local'?'Local Retail':x.type==='localWholesale'?'Local Wholesale':'Outstation Wholesale')}</td><td>{x.area}</td><td>{x.records}</td><td>{x.type!=='local'?x.boxes:'—'}</td><td>{x.type!=='local'?money(x.sales):'—'}</td><td><strong>{money(x.commission)}</strong></td></tr>)}</tbody></table></div>
   </div>)}
   {!driverPayoutShown.length&&<div className="emptyState">No deliveries for {payoutDriver==='all'?'any driver':(drivers.find(d=>d.id===payoutDriver)?.driver_name||'this driver')} in {periodLabel(from,to)}.</div>}
  </section>
  <section className="section card"><div className="sectionHead"><div><h2>Commission Details</h2><div className="sub">{periodLabel(from,to)} · {detailRows.length} {detailRows.length===1?'record':'records'} · {money(detailRows.reduce((n,o)=>n+Number(o.commission||0),0))} commission</div></div><div className="commissionDetailFilters"><PeriodPicker dates={deliveries.map(d=>d.order_date)} from={from} to={to} onChange={(a,b)=>{setFrom(a);setTo(b)}} allowAll label="Period" id="driver-detail-period"/><label className="field driverPick"><span>Driver</span><select value={selectedDriver} onChange={e=>setSelectedDriver(e.target.value)}><option value="all">All Drivers</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.driver_name}</option>)}</select></label></div></div>
   <div className="tableWrap"><table className="table"><thead><tr><th>Date</th><th>Driver</th><th>Customer</th><th>Type</th><th>Area</th><th>Boxes</th><th>Sales</th><th>Commission</th><th>Status</th></tr></thead><tbody>{detailRows.map(o=><tr key={o.id}><td>{o.order_date}</td><td>{o.driver?.driver_name||'—'}</td><td>{o.customer?.customer_name||'—'}</td><td>{(o.sales_area==='outstation'?'Outstation Wholesale':isWholesale(o)?'Local Wholesale':'Local Retail')}</td><td>{o.location}</td><td>{isWholesale(o)?o.delivery_quantity:'—'}</td><td>{money(o.sales_amount)}</td><td><strong>{money(o.commission)}</strong></td><td>{o.status}</td></tr>)}{!detailRows.length&&<tr><td colSpan={9}>No delivery commission records.</td></tr>}</tbody></table></div>
  </section>
 {dialog}</Shell>
}
