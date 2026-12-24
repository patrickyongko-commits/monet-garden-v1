'use client'
import {amount2,formatRM} from '@/lib/format'
import Link from 'next/link'
import {useEffect,useMemo,useState,Suspense} from 'react'
import {useSearchParams} from 'next/navigation'
import {supabase} from '@/lib/supabase'
import LinkText from '@/components/LinkText'
import Shell from '@/components/Shell'
import BannerMedia from '@/components/BannerMedia'
import {useConfirm} from '@/components/ConfirmDialog'
import DayPicker,{dayLabel} from '@/components/DayPicker'
const db=supabase
const statusOptions=[['confirmed','Confirmed'],['delivered_collected','Delivered / Collected'],['cancelled','Cancelled']]
const fulfilmentLabel=(v:string)=>v==='delivery'?'Delivery':v==='walk_in'?'Walk In':'Self Pick'
const iso=(d:Date)=>{const x=new Date(d.getTime()-d.getTimezoneOffset()*60000);return x.toISOString().slice(0,10)}
const dateShift=(n:number)=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)}
const money=(n:number)=>'RM '+Number(n||0).toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2})
const hhmm=(t?:string|null)=>t?String(t).slice(0,5):''
const timeLabel=(o:any)=>o.time_from&&o.time_to?`${hhmm(o.time_from)} – ${hhmm(o.time_to)}`:(hhmm(o.time_from)||hhmm(o.time_to)||'Flexible')
const nowHHMM=()=>{const d=new Date();return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`}
// An order is overdue when it is still "Confirmed" after its collection time has passed
// (for a flexible time: once the collection day is over).
function isOverdue(o:any){if(o.status!=='confirmed')return false;const d=o.collection_date||o.order_date||'';if(!d)return false;const today=dateShift(0);if(d<today)return true;if(d>today)return false;const end=hhmm(o.time_to)||hhmm(o.time_from);return !!end&&end<nowHHMM()}
export default function Orders(){
 return <Suspense fallback={<Shell active='Orders'><div className='card'>Loading orders…</div></Shell>}><OrdersContent/></Suspense>
}
function OrdersContent(){
 const params=useSearchParams();
 const [rows,setRows]=useState<any[]>([]),[q,setQ]=useState(''),[msg,setMsg]=useState(''),[dateMode,setDateMode]=useState<'collection'|'order'>('collection'),[dateFilter,setDateFilter]=useState('today'),[customDate,setCustomDate]=useState(''),[pickingDay,setPickingDay]=useState(false),[selected,setSelected]=useState<string[]>([]),[viewMode,setViewMode]=useState<'cards'|'list'>('cards'),[clock,setClock]=useState(0)
 const {confirmChange,dialog}=useConfirm()
 const orderName=(o:any)=>[o.customer_name||'No name',o.collection_date||o.order_date,money(Number(o.amount||0))].filter(Boolean).join(' · ')
 function statusLabel(v:string){return statusOptions.find(x=>x[0]===v)?.[1]||v||'Select Status'}
 async function togglePaid(o:any){const payment_status=o.payment_status==='paid'?'unpaid':'paid';const label=(v:string)=>v==='paid'?'Paid':'Unpaid';if(!await confirmChange(orderName(o),[{label:'Payment',from:label(o.payment_status),to:label(payment_status)}]))return;const {error}=await db.from('orders').update({payment_status}).eq('id',o.id);if(error)setMsg(/payment_status/.test(error.message)?'The Paid / Unpaid column is not in the database yet. Please run the SQL update first.':error.message);else setRows(x=>x.map(r=>r.id===o.id?{...r,payment_status}:r))}
 async function updateStatus(o:any,status:string){const id=o.id;if(!await confirmChange(orderName(o),[{label:'Status',from:statusLabel(o.status),to:statusLabel(status)}]))return;const {error}=await db.from('orders').update({status}).eq('id',id);if(error)setMsg(error.message);else setRows(x=>x.map(o=>o.id===id?{...o,status}:o))}
 function sendWhatsApp(o:any){const phone=String(o.customer_phone||'').trim();if(!phone){window.alert('No customer phone number is saved for this order. Please enter the Customer Phone No. in Order Details first.');return}const digits=phone.replace(/\D/g,''),clean=digits.startsWith('0')?'6'+digits:digits;if(clean.length<8){window.alert('Please enter a valid customer phone number in Order Details.');return}const item=o.order_type==='Others'&&o.other_item_type?o.other_item_type:(o.order_type||'-');const total=Number(o.amount||0);const collection=o.collection_date||'-';const time=o.time_from&&o.time_to?`${o.time_from} - ${o.time_to}`:(o.time_from||o.time_to||'Flexible');const text=`花礼订购｜ORDER FORM\n\n姓名 Name：${o.customer_name||'-'}\n电话 Contact：${o.customer_phone||'-'}\n订购日期 Order Date：${o.order_date||'-'}\n取花日期 Collection Date：${collection}\n取花时间 Collection Time：${time}\n\n花礼款式 Style：${item}\n数量 Quantity：${o.quantity||1}\n价格 Price：RM ${amount2(total)}\n备注 Remarks：${o.remarks||'-'}\n\n1. 鲜花无法完全复刻，照片仅供参考，最终以实际花材及成品为准。\nFresh flowers cannot be replicated exactly. Photos are for reference only; the final arrangement will be based on the actual flowers available.\n\n2. 退款政策 Refund Policy：\n所有费用一经确认取花日期后，均不可退款。\nAll payments are strictly non-refundable once the collection date has been confirmed.\n\n3. 更改日期 Date Change：\n如需更改取花日期，请至少提前 3 天提出申请。\nAny request to change the collection date must be made at least 3 days before the scheduled collection date.\n\n4. 改期费用 Rescheduling Fee：\n如在取花日期前 3 天内提出改期申请，将收取额外改期费用。\nRescheduling requests made within 3 days of the scheduled collection date will be subject to an additional rescheduling fee.\n\n感谢您选择 MONET GARDEN。\nThank you for choosing MONET GARDEN.`;window.open('https://wa.me/'+clean+'?text='+encodeURIComponent(text),'_blank')}
 async function deleteOrder(o:any){if(!window.confirm(`Delete order for ${o.customer_name||'this customer'}? It will move to Deleted History.`))return;const {error}=await db.from('orders').update({deleted_at:new Date().toISOString()}).eq('id',o.id);if(error)setMsg(error.message);else {setRows(x=>x.filter(row=>row.id!==o.id));setSelected(x=>x.filter(id=>id!==o.id))}}
 async function deleteSelected(){if(!selected.length)return;if(!window.confirm(`Delete ${selected.length} selected order${selected.length>1?'s':''}? They will move to Deleted History.`))return;const {error}=await db.from('orders').update({deleted_at:new Date().toISOString()}).in('id',selected);if(error)setMsg(error.message);else{setRows(x=>x.filter(row=>!selected.includes(row.id)));setSelected([]);setMsg(`${selected.length} order${selected.length>1?'s':''} moved to Deleted History.`)}}
 async function load(){
  setMsg('')
  const pageSize=1000
  const all:any[]=[]
  let from=0
  while(true){
    const {data,error}=await db.from('orders').select('*').is('deleted_at',null).range(from,from+pageSize-1)
    if(error){setMsg(error.message);return}
    const batch=data||[]
    all.push(...batch)
    if(batch.length<pageSize) break
    from+=pageSize
  }
  setRows(all)
}
useEffect(()=>{load()},[])
useEffect(()=>{try{const v=localStorage.getItem('mg-orders-view');if(v==='list'||v==='cards')setViewMode(v)}catch{}const t=window.setInterval(()=>setClock(c=>c+1),60000);return()=>window.clearInterval(t)},[])
function chooseView(v:'cards'|'list'){setViewMode(v);try{localStorage.setItem('mg-orders-view',v)}catch{}}
 const filtered=useMemo(()=>rows.filter(o=>{const d=dateMode==='order'?(o.order_date||''):(o.collection_date||o.order_date||'');const dateOk=dateFilter==='all'||(dateFilter==='overdue'?isOverdue(o):dateFilter==='today'?d===dateShift(0):dateFilter==='tomorrow'?d===dateShift(1):dateFilter==='yesterday'?d===dateShift(-1):dateFilter==='next7'?d>=dateShift(0)&&d<=dateShift(6):d===customDate);return dateOk&&(dateFilter!=='overdue'||isOverdue(o))&&JSON.stringify(o).toLowerCase().includes(q.toLowerCase())}).sort((a,b)=>{const ad=(dateMode==='order'?(a.order_date||''):(a.collection_date||a.order_date||''))||'9999-12-31',bd=(dateMode==='order'?(b.order_date||''):(b.collection_date||b.order_date||''))||'9999-12-31';if(ad!==bd)return ad.localeCompare(bd);const ao=isOverdue(a)?0:1,bo=isOverdue(b)?0:1;if(ao!==bo)return ao-bo;return (hhmm(a.time_from)||hhmm(a.time_to)||'99:99').localeCompare(hhmm(b.time_from)||hhmm(b.time_to)||'99:99')}),[rows,q,dateFilter,customDate,dateMode,clock])
 const upcoming7=useMemo(()=>rows.filter(o=>o.status!=='cancelled'&&(o.collection_date||o.order_date)>=dateShift(0)&&(o.collection_date||o.order_date)<=dateShift(6)).sort((a,b)=>(a.collection_date||a.order_date||'').localeCompare(b.collection_date||b.order_date||'')),[rows]);
 const [showUpcoming,setShowUpcoming]=useState(true);
 useEffect(()=>{const targetDate=params.get('date');if(targetDate){setDateMode(params.get('mode')==='order'?'order':'collection');setDateFilter('custom');setCustomDate(targetDate);setPickingDay(false)}},[params]);
 const activeRows=rows.filter(o=>o.status!=='cancelled');
 const totalRevenue=activeRows.reduce((s,o)=>s+Number(o.amount||0),0);
 const now=new Date(); const monthPrefix=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
 const thisMonthRevenue=activeRows.filter(o=>(o.order_date||'').startsWith(monthPrefix)).reduce((s,o)=>s+Number(o.amount||0),0);
 const currentMonthTypeRows=useMemo(()=>{const map=new Map<string,{orders:number;quantity:number;sales:number}>();for(const o of rows){if(o.status==='cancelled'||!(o.order_date||'').startsWith(monthPrefix))continue;const label=o.order_type==='Others'&&o.other_item_type?`Others · ${o.other_item_type}`:(o.order_type||'Others');const item=map.get(label)||{orders:0,quantity:0,sales:0};item.orders++;item.quantity+=Number(o.quantity||1);item.sales+=Number(o.amount||0);map.set(label,item)}return [...map.entries()].map(([name,data])=>({name,...data})).sort((a,b)=>b.sales-a.sales)},[rows,monthPrefix]);
 const allFilteredSelected=filtered.length>0 && filtered.every(o=>selected.includes(o.id));
 const todayKey=dateShift(0);
 const overdueRows=rows.filter(isOverdue);
 
 const collectionTodayAmount=rows.filter(o=>o.status!=='cancelled'&&(o.collection_date||o.order_date)===todayKey).reduce((sum,o)=>sum+Number(o.amount||0),0);
 const orderTodayAmount=rows.filter(o=>o.status!=='cancelled'&&(o.order_date||'')===todayKey).reduce((sum,o)=>sum+Number(o.amount||0),0);
 function toggleAll(){setSelected(allFilteredSelected?[]:filtered.map(o=>o.id))}
 return <Shell active="Orders">
  <div className="top ordersPageTop pageBanner">
    <BannerMedia focus="center 40%" page="orders"/>
    <div className="ordersPageIntro"><div className="title">Orders</div><div className="sub">Collections, order dates and customer details in one place.</div></div>
    <div className="ordersTopActions bannerActions"><Link className="btn primary ordersNewOrderButton" href="/orders/new">+ New Order</Link><Link className="btn bannerAside" href="/orders/deleted">Deleted History</Link></div>
  </div>
  {msg&&<div className="msg">{msg}</div>}
 <div className="card ordersWorkspace">
    <section className="upcomingOrdersPanel">
    <div className="upcomingOrdersHead"><div><h2>Upcoming 7 Days</h2><p>Daily collection volume and value · today and the next six days.</p></div><div className="upcomingOrdersHeadActions"><div className="upcomingOrdersCount"><strong>{upcoming7.length}</strong><span>Total Orders</span><small>Next 7 days</small></div><button type="button" className="btn" onClick={()=>setShowUpcoming(v=>!v)}>{showUpcoming?'Hide Schedule':'Show Schedule'}</button></div></div>
    {showUpcoming&&<div className="upcomingOrdersStrip">{Array.from({length:7},(_,i)=>{const d=dateShift(i);const dayRows=upcoming7.filter(x=>(x.collection_date||x.order_date)===d);const amount=dayRows.reduce((sum,x)=>sum+Number(x.amount||0),0);const paidAmt=dayRows.filter(x=>x.payment_status==='paid').reduce((sum,x)=>sum+Number(x.amount||0),0);const unpaidAmt=amount-paidAmt;return <Link href={`/orders?date=${d}&mode=collection`} className={d===todayKey?'upcomingOrderMini scheduleDayCard today':'upcomingOrderMini scheduleDayCard'} key={d}><div className="scheduleDayTop"><span>{d===todayKey?'TODAY':new Date(d+'T00:00:00').toLocaleDateString('en-MY',{weekday:'short'})}</span><em>{dayRows.length}</em></div><strong className="scheduleDayDate">{new Date(d+'T00:00:00').toLocaleDateString('en-MY',{day:'2-digit',month:'short'})}</strong><b className="scheduleDayAmount">{money(amount)}</b>{dayRows.length>0&&<span className="dayPay">{paidAmt>0&&<i className="isPaid">Paid {money(paidAmt)}</i>}{unpaidAmt>0&&<i className="isUnpaid">Unpaid {money(unpaidAmt)}</i>}</span>}<small>{dayRows.length===1?'1 order':`${dayRows.length} orders`}</small></Link>})}{!upcoming7.length&&<div className="emptyState">No upcoming orders in the next seven days.</div>}</div>}
  </section>
    <div className="ordersFilterHead">
      <div><h2>{dateMode==='collection'?'Orders by Collection Date':'Orders by Order Date'}</h2><div className="sub">Today · {money(collectionTodayAmount)} to collect · {money(orderTodayAmount)} ordered</div>{(()=>{const vis=filtered.filter(o=>o.status!=='cancelled');const paid=vis.filter(o=>o.payment_status==='paid').reduce((n,o)=>n+Number(o.amount||0),0);const unpaid=vis.reduce((n,o)=>n+Number(o.amount||0),0)-paid;return vis.length?<div className="payTotals"><span className="isPaid">Paid {money(paid)}</span><span className="isUnpaid">Unpaid {money(unpaid)}</span></div>:null})()}</div>
      <div className="segmented" role="group" aria-label="Show orders by">
        <button type="button" aria-pressed={dateMode==='collection'} className={dateMode==='collection'?'on':''} onClick={()=>{setDateMode('collection');setDateFilter('today');setPickingDay(false);setCustomDate(todayKey)}}>Collection Date</button>
        <button type="button" aria-pressed={dateMode==='order'} className={dateMode==='order'?'on':''} onClick={()=>{setDateMode('order');setDateFilter('today');setPickingDay(false);setCustomDate(todayKey)}}>Order Date</button>
      </div>
    </div>
    {overdueRows.length>0&&<div className="overdueBanner" role="status"><span><b>{overdueRows.length} {overdueRows.length===1?'order is':'orders are'} past collection time</b> and still marked Confirmed.</span><button type="button" className="btn" onClick={()=>{setDateMode('collection');setDateFilter('overdue');setPickingDay(false);setCustomDate('')}}>Show {overdueRows.length===1?'it':'them'}</button></div>}
    <div className="quickBar">
      <button className={dateFilter==='today'?'quickActive':''} onClick={()=>{setDateFilter('today');setPickingDay(false);setCustomDate(todayKey)}}>Today</button>
      <button className={dateFilter==='tomorrow'?'quickActive':''} onClick={()=>{setDateFilter('tomorrow');setPickingDay(false);setCustomDate('')}}>Tomorrow</button>
      <button className={dateFilter==='yesterday'?'quickActive':''} onClick={()=>{setDateFilter('yesterday');setPickingDay(false);setCustomDate('')}}>Yesterday</button>
      <button className={dateFilter==='next7'?'quickActive':''} onClick={()=>{setDateFilter('next7');setPickingDay(false);setCustomDate('')}}>Next 7 Days</button>
      <button type="button" className={dateFilter==='custom'?'quickActive':''} aria-expanded={pickingDay} onClick={()=>setPickingDay(v=>!v)}>{dateFilter==='custom'&&customDate?dayLabel(customDate):'Custom Date'} <span aria-hidden="true">{pickingDay?'▴':'▾'}</span></button>
      <button className={dateFilter==='all'?'quickActive':''} onClick={()=>{setDateFilter('all');setPickingDay(false);setCustomDate('')}}>All Dates</button>
      {overdueRows.length>0&&<button className={dateFilter==='overdue'?'quickActive overdueQuick':'overdueQuick'} onClick={()=>{setDateMode('collection');setDateFilter('overdue');setPickingDay(false);setCustomDate('')}}>Overdue ({overdueRows.length})</button>}
    </div>
    {pickingDay&&<DayPicker value={dateFilter==='custom'?customDate:''} label={dateMode==='collection'?'Select collection date':'Select order date'} onPick={day=>{setDateFilter('custom');setCustomDate(day);setPickingDay(false)}}/>}
    <div className="ordersSearchRow"><input className="searchInput" style={{marginTop:0,flex:1,minWidth:280}} placeholder="Search order, customer, phone, florist or type..." value={q} onChange={e=>setQ(e.target.value)}/>{selected.length>0&&<button className="danger" onClick={deleteSelected}>Delete Selected ({selected.length})</button>}</div>
    <div className="ordersSelectAllBar"><label className="selectAllControl"><input type="checkbox" checked={allFilteredSelected} onChange={toggleAll}/><span>Select All</span></label><span>{filtered.length} {filtered.length===1?'order':'orders'}</span><div className="segmented viewToggle" role="group" aria-label="Layout"><button type="button" aria-pressed={viewMode==='cards'} className={viewMode==='cards'?'on':''} onClick={()=>chooseView('cards')}>Cards</button><button type="button" aria-pressed={viewMode==='list'} className={viewMode==='list'?'on':''} onClick={()=>chooseView('list')}>List</button></div>{selected.length>0&&<span className="selectedCount">{selected.length} selected</span>}</div>
    {viewMode==='list'?<div className="ordersCompactWrap"><table className="ordersCompact"><thead><tr><th aria-label="Select"></th><th>Collection</th><th>Customer</th><th>Item</th><th className="num">Total</th><th>Status</th><th aria-label="Actions"></th></tr></thead><tbody>{filtered.map(o=>{const item=o.order_type==='Others'&&o.other_item_type?o.other_item_type:(o.order_type||'-');const late=isOverdue(o);return <tr key={o.id} className={late?'isOverdue':''}>
        <td><input type="checkbox" aria-label={`Select order for ${o.customer_name||'customer'}`} checked={selected.includes(o.id)} onChange={e=>setSelected(x=>e.target.checked?[...x,o.id]:x.filter(id=>id!==o.id))}/></td>
        <td><b>{timeLabel(o)}</b><small>{dateFilter==='today'||dateFilter==='tomorrow'||dateFilter==='yesterday'?'':(o.collection_date||'-')+' · '}{fulfilmentLabel(o.fulfilment)}</small>{late&&<em className="overdueBadge">Overdue</em>}</td>
        <td><b>{o.customer_name||'-'}</b><small>{o.customer_phone||'No phone'}</small></td>
        <td><b>{item}{Number(o.quantity||1)>1?` × ${o.quantity}`:''}</b>{o.remarks&&<small className="clamp1">{o.remarks}</small>}</td>
        <td className="num"><button type="button" className={'payPill '+(o.payment_status==='paid'?'isPaid':'isUnpaid')} onClick={()=>togglePaid(o)} title="Tap to switch Paid / Unpaid"><b>{money(Number(o.amount||0))}</b><small>{o.payment_status==='paid'?'Paid':'Unpaid'}</small></button></td>
        <td><select className={'statusSelect status-'+(o.status||'')} aria-label="Order status" value={o.status||''} onChange={e=>updateStatus(o,e.target.value)}>{statusOptions.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></td>
        <td className="rowActions"><Link className="btn" href={`/orders/new?edit=${o.id}`}>Edit</Link><button className="whatsapp" onClick={()=>sendWhatsApp(o)}>WhatsApp</button></td>
      </tr>})}</tbody></table>{!filtered.length&&<div className="emptyState">No orders for this view.</div>}</div>:
    <div className="orderCards ordersListGrid" style={{marginTop:14}}>
      {filtered.map(o=>{
        const total=Number(o.amount||0);
        const item=o.order_type==='Others'&&o.other_item_type?o.other_item_type:(o.order_type||'-');
        const time=timeLabel(o);const late=isOverdue(o);
        return <div className={late?'orderCard isOverdue':'orderCard'} key={o.id}>
          <div className="orderCardTop">
            <label className="orderCheck"><input type="checkbox" checked={selected.includes(o.id)} onChange={e=>setSelected(x=>e.target.checked?[...x,o.id]:x.filter(id=>id!==o.id))}/><span>Select</span></label>
            {late&&<em className="overdueBadge">Overdue · not yet collected</em>}<div className="orderCardStatus"><select className={'statusSelect status-'+(o.status||'')} value={o.status||''} onChange={e=>updateStatus(o,e.target.value)}>{statusOptions.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>
          </div>
          <div className="orderGroups">
            <div className="orderGroup collectionGroup"><div className="groupLabel">Collection</div><div className="groupMain"><strong className="collectionDate">{o.collection_date||'-'}</strong><span className="collectionTime">{time}</span></div><span className="fulfilmentBadge">{fulfilmentLabel(o.fulfilment)}</span>{o.fulfilment==='delivery'&&o.address&&<div className="groupSub addressText"><LinkText text={o.address}/></div>}</div>
            <div className="orderGroup"><div className="groupLabel">Customer</div><div className="groupMain"><strong>{o.customer_name||'-'}</strong></div><div className="groupSub">{o.customer_phone||'No telephone number'}</div>{o.customer_source&&<div className="groupSub">Source · {o.customer_source}</div>}</div>
            <div className="orderGroup"><div className="groupLabel">Item</div><div className="groupMain"><strong>{item}</strong></div><div className="groupSub">Quantity <b>{o.quantity||1}</b>{o.occasion?<> · {o.occasion}</>:null}</div></div>
            <div className={'orderGroup paymentGroup '+(o.payment_status==='paid'?'isPaid':'isUnpaid')}><div className="groupLabel">Amount · {o.payment_status==='paid'?'Paid':'Unpaid'}</div><div className="paymentLines"><span>Total <b>{money(total)}</b></span></div><button type="button" className="payToggle" onClick={()=>togglePaid(o)}>{o.payment_status==='paid'?'Mark Unpaid':'Mark Paid'}</button></div>
            <div className="orderGroup notesGroup"><div className="groupLabel">Reference & Remarks</div><div className="referenceMini">{(()=>{const imgs=(Array.isArray(o.reference_images)&&o.reference_images.length?o.reference_images:[o.reference_image_url]).filter(Boolean);return imgs.length?<span className="refThumbs">{imgs.slice(0,3).map((u:string,i:number)=><a key={i} href={u} target="_blank" rel="noreferrer"><img src={u} alt={`Reference ${i+1}`}/></a>)}</span>:<span className="noReference">No reference</span>})()}<div>{o.remarks?<div className="remarkText">{o.remarks}</div>:<div className="groupSub">No remarks</div>}</div></div></div>
          </div>
          <div className="orderActionBar cardActionBar"><span className="actionLabel">Order Actions</span><Link className="btn" href={`/orders/new?edit=${o.id}`}>View / Edit</Link><Link className="btn" href={`/orders/new?duplicate=${o.id}`}>Duplicate</Link><button className="danger" onClick={()=>deleteOrder(o)}>Delete</button><button className="whatsapp" onClick={()=>sendWhatsApp(o)}>WhatsApp</button></div>
        </div>
      })}
      {!filtered.length&&<div className="emptyState">{dateFilter==='overdue'?'Nothing is overdue. Every past order has been marked Delivered / Collected or Cancelled.':'No orders for this view.'}</div>}
    </div>}
  </div>
  <section className="section card ordersTypeBreakdown"><div className="sectionHead"><div><h2>This Month · Sales by Item Type</h2><div className="sub">Monthly order quantity and sales by florist product type. Cancelled orders are excluded.</div></div><span className="ordersTypeMonth">{new Date(monthPrefix+'-01T00:00:00').toLocaleDateString('en-MY',{month:'long',year:'numeric'})}</span></div><div className="ordersTypeGrid">{currentMonthTypeRows.map(item=><div className="ordersTypeCard" key={item.name}><span>{item.name}</span><small>{item.orders} {item.orders===1?'order':'orders'} · {item.quantity} {item.quantity===1?'item':'items'}</small><strong>{money(item.sales)}</strong></div>)}{!currentMonthTypeRows.length&&<div className="emptyState">No florist sales for this month.</div>}</div></section>
  {dialog}
</Shell>}
