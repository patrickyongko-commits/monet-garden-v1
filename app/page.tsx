'use client'
import Image from 'next/image'
import React from 'react'
import Link from 'next/link'
import Shell from '@/components/Shell'
import {holidayStatus} from '@/lib/holidays'
import SalesTrendChart from '@/components/SalesTrendChart'
import {FlowerIcon,PinIcon,TruckIcon,SumIcon} from '@/components/Icons'
import {useEffect,useMemo,useRef,useState} from 'react'
import * as XLSX from 'xlsx'
import {supabase} from '@/lib/supabase'
const db=supabase
const iso=(d:Date)=>{const x=new Date(d.getTime()-d.getTimezoneOffset()*60000);return x.toISOString().slice(0,10)}
const shift=(n:number)=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)}
const pretty=(s:string)=>s?new Date(s+'T00:00:00').toLocaleDateString('en-MY',{day:'2-digit',month:'short',year:'numeric'}):'-'
const rm=(n:number)=>'RM '+Number(n||0).toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2})
export default function Home(){
 const [user,setUser]=useState<any>(null),[orders,setOrders]=useState<any[]>([]),[deliverySales,setDeliverySales]=useState<any[]>([]),[loading,setLoading]=useState(true),[importMsg,setImportMsg]=useState(''),[isAdmin,setIsAdmin]=useState(false),[brandVideoUrl,setBrandVideoUrl]=useState(''),[brandImageUrl,setBrandImageUrl]=useState(''),[dashboardVideoPlaying,setDashboardVideoPlaying]=useState(false),[videoBusy,setVideoBusy]=useState(false),[videoMessage,setVideoMessage]=useState(''),[fileRef]=useState(useRef<HTMLInputElement|null>(null)),[quickDate,setQuickDate]=useState('today'),[collectionDateCustom,setCollectionDateCustom]=useState(''),[dashboardTab,setDashboardTab]=useState('collection'),[orderDateQuick,setOrderDateQuick]=useState('today'),[orderDateCustom,setOrderDateCustom]=useState('')
 const [dashboardClock,setDashboardClock]=useState({date:'',time:''})
 useEffect(()=>{db.auth.getUser().then(({data})=>{setUser(data.user);if(data.user)load()});const {data}=db.auth.onAuthStateChange((_e,s)=>{setUser(s?.user??null);if(s)load()});return()=>data.subscription.unsubscribe()},[])
 useEffect(()=>{const tick=()=>{const now=new Date();setDashboardClock({date:new Intl.DateTimeFormat('en-MY',{timeZone:'Asia/Kuala_Lumpur',weekday:'long',day:'2-digit',month:'long',year:'numeric'}).format(now),time:new Intl.DateTimeFormat('en-MY',{timeZone:'Asia/Kuala_Lumpur',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(now)})};tick();const timer=window.setInterval(tick,1000);return()=>window.clearInterval(timer)},[])
 useEffect(()=>{if(!user){setIsAdmin(false);setBrandVideoUrl('');setBrandImageUrl('');return}let alive=true;(async()=>{const {data:profile}=await db.from('profiles').select('role').eq('id',user.id).maybeSingle();if(alive)setIsAdmin(profile?.role==='admin');let stamp=new Date().toISOString().slice(0,10);try{const {data:files}=await db.storage.from('brand-videos').list('dashboard',{limit:20});const vid:any=files?.find((f:any)=>f.name==='brand-video.mp4');const t=vid?.updated_at||vid?.created_at;if(t)stamp=String(new Date(t).getTime())}catch{}/* phones, data-saver and reduced-motion: show the still image, skip the video download */const skipVideo=window.matchMedia('(max-width:700px)').matches||window.matchMedia('(prefers-reduced-motion: reduce)').matches||(navigator as any).connection?.saveData===true;const {data:video}=db.storage.from('brand-videos').getPublicUrl('dashboard/brand-video.mp4');const {data:image}=db.storage.from('brand-videos').getPublicUrl('dashboard/brand-image.jpg');if(alive){setBrandVideoUrl(skipVideo?'':video.publicUrl+'?v='+stamp);setBrandImageUrl(image.publicUrl+'?v='+stamp)}})();return()=>{alive=false}},[user])
 async function uploadBrandVideo(file:File){setVideoMessage('');if(!isAdmin){setVideoMessage('Admin access required.');return}if(!['video/mp4','video/webm','video/quicktime'].includes(file.type)){setVideoMessage('Please upload MP4, WebM or MOV video.');return}if(file.size>100*1024*1024){setVideoMessage('Video must be 100 MB or smaller.');return}setVideoBusy(true);const {error}=await db.storage.from('brand-videos').upload('dashboard/brand-video.mp4',file,{upsert:true,contentType:file.type,cacheControl:'60'});if(error)setVideoMessage(error.message);else{const {data}=db.storage.from('brand-videos').getPublicUrl('dashboard/brand-video.mp4');setBrandVideoUrl(data.publicUrl+'?v='+Date.now());setVideoMessage('Brand video updated successfully.')}setVideoBusy(false)}
 async function load(){const [{data:orderData},{data:deliveryData}]=await Promise.all([db.from('orders').select('*').is('deleted_at',null),db.from('wholesale_orders').select('id,order_date,sales_amount,status,sales_area,delivery_quantity,customer_id,location,delivery_fee').is('deleted_at',null)]);setOrders(orderData||[]);setDeliverySales(deliveryData||[]);setLoading(false)}
 async function signout(){await db.auth.signOut()}
 function excelDate(value:any){if(value===null||value===undefined||value==='')return null;if(typeof value==='number'){const d=XLSX.SSF.parse_date_code(value);if(d&&d.y&&d.m&&d.d)return `${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`;}if(value instanceof Date&&!isNaN(value.getTime()))return `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`;const s=String(value).trim();if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;const m=s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);if(m)return `${m[3]}-${String(m[2]).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}`;return null}
function excelTime(value:any){if(value===null||value===undefined||value==='')return null;if(typeof value==='number'){const mins=Math.round(value*24*60)%1440;return `${String(Math.floor(mins/60)).padStart(2,'0')}:${String(mins%60).padStart(2,'0')}`;}const s=String(value).trim();const m=s.match(/(\d{1,2}):(\d{2})/);return m?`${String(Number(m[1])).padStart(2,'0')}:${m[2]}`:null}
function excelNumber(value:any){if(value===null||value===undefined||value==='')return 0;if(typeof value==='number'&&Number.isFinite(value))return value;const s=String(value).replace(/RM/gi,'').replace(/,/g,'').trim();if(!s)return 0;const n=Number(s);return Number.isFinite(n)?n:0}

async function importFile(file:File){setImportMsg('');try{const buf=await file.arrayBuffer(),wb=XLSX.read(buf,{type:'array',cellDates:true});let ws:any=null;for(const name of wb.SheetNames){const candidate=wb.Sheets[name], firstRow = (XLSX.utils.sheet_to_json<any[]>(candidate,{header:1,defval:'',range:0})[0] || []) as any[], hdr=firstRow.map((x:any)=>String(x).trim().toLowerCase());if(hdr.includes('order date')){ws=candidate;break}}if(!ws)ws=wb.Sheets[wb.SheetNames[0]];const data:any[]=XLSX.utils.sheet_to_json(ws,{defval:'',raw:true});if(!data.length){setImportMsg('No rows found in the file.');return}const {data:{user}}=await db.auth.getUser();if(!user){setImportMsg('Please sign in.');return}const payload=data.map(row=>({order_type:(()=>{const raw=row['Order Type']??row['Item Type']??row['order_type']??row['item_type']??'';const key=String(raw).trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ');const types:any={'bouquet':'Bouquet','bridal bouquet':'Bridal Bouquet','corsage':'Corsage','basket':'Basket','stand':'Stand','table arrangement':'Table Arrangement','vase':'Vase','wedding deco':'Wedding Deco','wedding decoration':'Wedding Deco','centerpiece':'Centerpiece','centre piece':'Centerpiece','workshop':'Workshop','others':'Others'};return types[key]||String(raw).trim()||'Others'})(),other_item_type:row['Other Item Type']||row['other_item_type']||null,occasion:row['Occasion']||row['occasion']||null,customer_name:row['Customer']||row['Customer Name']||row['customer_name']||null,customer_phone:row['Phone']||row['Phone Number']||row['customer_phone']||null,florist_name:row['Florist']||row['Florist Name']||row['florist_name']||'',order_date:excelDate(row['Order Date']??row['order_date']),collection_date:excelDate(row['Collection Date']??row['Delivery Date']??row['collection_date']??row['delivery_date']),time_from:excelTime(row['Time From']??row['time_from']),time_to:excelTime(row['Time To']??row['time_to']),fulfilment:({'Self Pick':'self_pick','Delivery':'delivery','Walk In':'walk_in','self_pick':'self_pick','delivery':'delivery','walk_in':'walk_in'} as any)[row['Fulfilment']||row['fulfilment']||'Self Pick']||'self_pick',address:row['Address']||row['Delivery Address']||row['address']||null,quantity:Math.max(1,Math.round(excelNumber(row['Quantity']??row['Qty']??row['quantity']??1))),unit_price:excelNumber(row['Unit Price']??row['Unit Price (RM)']??row['unit_price']??0),amount:(()=>{const q=Math.max(1,Math.round(excelNumber(row['Quantity']??row['Qty']??row['quantity']??1)));const u=excelNumber(row['Unit Price']??row['Unit Price (RM)']??row['unit_price']??0);const t=excelNumber(row['Total Amount']??row['Total (RM)']??row['Amount']??row['Amount (RM)']??row['Total']??row['amount']??0);return t>0?t:q*u})(),status:(({Confirmed:'confirmed',Delivered:'delivered_collected',Collected:'delivered_collected',Cancelled:'cancelled',Canceled:'cancelled'} as any)[row['Status']||row['status']]||row['Status']||row['status']||'confirmed').toString().toLowerCase(),remarks:row['Remarks']||row['remarks']||null,created_by:user.id,deleted_at:null})).filter(x=>x.order_date);if(!payload.length){setImportMsg('No valid rows. Please include Order Date. Florist and Phone are optional.');return}const {error}=await db.from('orders').insert(payload);if(error)setImportMsg(error.message);else{setImportMsg(`${payload.length} order${payload.length>1?'s':''} imported successfully.`);load()}}catch(e:any){setImportMsg(e?.message||'Unable to import file.')}}
 const now=new Date(),monthPrefix=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
 const monthOrders=orders.filter(o=>(o.order_date||'').startsWith(monthPrefix)&&o.status!=='cancelled');
 const monthConfirmed=monthOrders.filter(o=>o.status==='confirmed');
 const monthCompleted=monthOrders.filter(o=>o.status==='delivered_collected');
 const floristSales=monthOrders.reduce((s,o)=>s+Number(o.amount||0),0);
 const deliveredCollectedAmount=monthCompleted.reduce((s,o)=>s+Number(o.amount||0),0);
 const pendingOrders=monthConfirmed.length;
 const deliveryMonth=deliverySales.filter(o=>(o.order_date||'').startsWith(monthPrefix)&&o.status!=='cancelled');
 const localDelivery=deliveryMonth.filter(o=>o.sales_area==='local');
 const outstationDelivery=deliveryMonth.filter(o=>o.sales_area==='outstation');
 const monthOutSales=outstationDelivery.reduce((s,o)=>s+Number(o.sales_amount||0),0);
 const confirmedAmount=monthConfirmed.reduce((s,o)=>s+Number(o.amount||0),0);
 const outstationBoxes=outstationDelivery.reduce((n,o)=>n+Number(o.delivery_quantity||1),0);
 const activeOrders=orders.filter(o=>o.status!=='cancelled');
 const previousDate=new Date(now.getFullYear(),now.getMonth()-1,1);
 const previousMonthPrefix=`${previousDate.getFullYear()}-${String(previousDate.getMonth()+1).padStart(2,'0')}`;
 // Banner copy: greeting by time of day, and what's left to collect today.
 const heroHour=now.getHours();
 const heroGreeting=heroHour<12?'Good morning':heroHour<18?'Good afternoon':'Good evening';
 const heroToday=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
 const heroToCollect=activeOrders.filter(o=>o.collection_date===heroToday&&o.status==='confirmed').length;
 const heroLine=heroToCollect>0?`${heroToCollect} ${heroToCollect===1?'order is':'orders are'} waiting to be collected or delivered today.`:'Every order for today is done. Time to get tomorrow\'s flowers ready.';
 // Compare like with like: this month so far (day 1 to today) against the same days of last month.
 const comparisonDay=Math.min(now.getDate(),new Date(previousDate.getFullYear(),previousDate.getMonth()+1,0).getDate());
 const withinComparisonDays=(d:string)=>Number((d||'').slice(8,10))<=comparisonDay;
 const samePeriodLabel=(prefix:string)=>`1–${comparisonDay} ${new Date(prefix+'-01T00:00:00').toLocaleDateString('en-MY',{month:'short'})}`;
 const previousMonthFullOrders=activeOrders.filter(o=>(o.order_date||'').startsWith(previousMonthPrefix));
 const previousMonthOrders=previousMonthFullOrders.filter(o=>withinComparisonDays(o.order_date));
 const previousMonthFullDeliveries=deliverySales.filter(o=>o.status!=='cancelled'&&(o.order_date||'').startsWith(previousMonthPrefix));
 const previousMonthDeliveries=previousMonthFullDeliveries.filter(o=>withinComparisonDays(o.order_date));
 const previousMonthFullTotal=previousMonthFullOrders.reduce((n,o)=>n+Number(o.amount||0),0)+previousMonthFullDeliveries.filter(o=>o.sales_area==='outstation').reduce((n,o)=>n+Number(o.sales_amount||0),0);
 const currentMonthSalesByChannel={florist:monthOrders.filter(o=>withinComparisonDays(o.order_date)).reduce((n,o)=>n+Number(o.amount||0),0),outstation:outstationDelivery.filter(o=>withinComparisonDays(o.order_date)).reduce((n,o)=>n+Number(o.sales_amount||0),0)};
 const previousMonthSalesByChannel={florist:previousMonthOrders.reduce((n,o)=>n+Number(o.amount||0),0),outstation:previousMonthDeliveries.filter(o=>o.sales_area==='outstation').reduce((n,o)=>n+Number(o.sales_amount||0),0)};
 const currentMonthCombined=currentMonthSalesByChannel.florist+currentMonthSalesByChannel.outstation;
 const previousMonthCombined=previousMonthSalesByChannel.florist+previousMonthSalesByChannel.outstation;
 const dashboardMonthComparison=[
  {key:'florist',label:'Florist Orders',current:currentMonthSalesByChannel.florist,previous:previousMonthSalesByChannel.florist},
  {key:'outstation',label:'Outstation Sales',current:currentMonthSalesByChannel.outstation,previous:previousMonthSalesByChannel.outstation}
 ].map(x=>({...x,change:x.previous>0?((x.current-x.previous)/x.previous)*100:null}));
 const dashboardMonthGrowth=previousMonthCombined>0?((currentMonthCombined-previousMonthCombined)/previousMonthCombined)*100:null;
 const upcoming7=activeOrders.filter(o=>{const d=o.collection_date||o.order_date;return d>=shift(0)&&d<=shift(6)});
 const upcomingByDay=Array.from({length:7},(_,i)=>{const date=shift(i);const dayOrders=activeOrders.filter(o=>(o.collection_date||o.order_date)===date);return {date,count:dayOrders.length,qty:dayOrders.reduce((s,o)=>s+Number(o.quantity||1),0),amount:dayOrders.reduce((s,o)=>s+Number(o.amount||0),0)}});
 const allMonthKeys=Array.from(new Set([...activeOrders.map(o=>(o.order_date||'').slice(0,7)),...deliverySales.map(o=>(o.order_date||'').slice(0,7))].filter(Boolean))).sort();
 const monthlySales=allMonthKeys.slice(-6).map(month=>({month,orders:activeOrders.filter(o=>(o.order_date||'').startsWith(month)).reduce((s,o)=>s+Number(o.amount||0),0),delivery:deliverySales.filter(o=>(o.order_date||'').startsWith(month)&&o.status!=='cancelled'&&o.sales_area==='outstation').reduce((s,o)=>s+Number(o.sales_amount||0),0)}));
 const [chartYear,setChartYear]=useState(String(now.getFullYear())),[chartFrom,setChartFrom]=useState(`${now.getFullYear()}-01`),[chartTo,setChartTo]=useState(monthPrefix);
 const [chartMode,setChartMode]=useState<'year'|'custom'>('year');
 const chartRows=Array.from({length:12},(_,i)=>{const month=`${chartYear}-${String(i+1).padStart(2,'0')}`;return {month,florist:activeOrders.filter(o=>(o.order_date||'').startsWith(month)).reduce((s,o)=>s+Number(o.amount||0),0),delivery:deliverySales.filter(o=>o.status!=='cancelled'&&o.sales_area==='outstation'&&(o.order_date||'').startsWith(month)).reduce((s,o)=>s+Number(o.sales_amount||0),0)}});
 // Year view starts at the first month that has sales and stops at the current month,
 // so months before the business used the portal don't flatten the line.
 const firstDataIndex=chartRows.findIndex(x=>x.florist>0||x.delivery>0);
 const yearChartRows=chartRows.filter((x,i)=>(firstDataIndex<0||i>=firstDataIndex)&&x.month<=monthPrefix);
 const visibleChartRows=chartMode==='year'?(yearChartRows.length?yearChartRows:chartRows):chartRows.filter(x=>x.month>=chartFrom&&x.month<=chartTo);
 const chartMax=Math.max(1,...visibleChartRows.map(x=>Math.max(x.florist,x.delivery)));
 const [chartHover,setChartHover]=useState<{month:string;series:string;amount:number;left:number;top:number}|null>(null);
 const chartPoint=(value:number,index:number)=>{const x=visibleChartRows.length<=1?450:(index/(visibleChartRows.length-1))*900;const y=242-(value/chartMax)*224;return `${x},${y}`};
 const floristPoints=visibleChartRows.map((x,i)=>chartPoint(x.florist,i)).join(' ');
 const deliveryPoints=visibleChartRows.map((x,i)=>chartPoint(x.delivery,i)).join(' ');
 const typeRows=Object.entries(monthOrders.reduce((acc:any,o)=>{const key=o.order_type==='Others'&&o.other_item_type?o.other_item_type:(o.order_type||'Others');if(!acc[key])acc[key]={name:key,count:0,amount:0};acc[key].count++;acc[key].amount+=Number(o.amount||0);return acc},{})).map(([name,v]:any)=>({name,...v})).sort((x:any,y:any)=>y.amount-x.amount);
 const thisYear=String(now.getFullYear());
 const annualFlorist=activeOrders.filter(o=>(o.order_date||'').startsWith(thisYear)).reduce((s,o)=>s+Number(o.amount||0),0);
 const annualDelivery=deliverySales.filter(o=>o.status!=='cancelled'&&o.sales_area==='outstation'&&(o.order_date||'').startsWith(thisYear)).reduce((s,o)=>s+Number(o.sales_amount||0),0);
 const confirmed=monthConfirmed.length,collected=monthCompleted.length,bouquetUpcoming=upcoming7.filter(o=>o.order_type==='Bouquet').reduce((s,o)=>s+Number(o.quantity||1),0);
 const quickDateValue=quickDate==='today'?shift(0):quickDate==='tomorrow'?shift(1):quickDate==='yesterday'?shift(-1):quickDate==='custom'?collectionDateCustom:''
 const quickRows=useMemo(()=>{if(quickDate==='all')return [...activeOrders].sort(sortByCollection);if(quickDate==='upcoming')return activeOrders.filter(o=>(o.collection_date||o.order_date)>=shift(0)).sort(sortByCollection);return activeOrders.filter(o=>(o.collection_date||o.order_date)===quickDateValue).sort(sortByCollection)},[orders,quickDate,collectionDateCustom])
 if(!user)return <Login/>
 return <Shell active="Dashboard"><div className="main"><section className="brandVideoHero"><div className="brandVideoFrame dashboardVideoFrame">{brandVideoUrl?<video className={`brandVideoBg ${dashboardVideoPlaying?"isPlaying":""}`} key={brandVideoUrl} src={brandVideoUrl} autoPlay muted loop playsInline preload="auto" poster="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" onPlaying={()=>setDashboardVideoPlaying(true)} onWaiting={()=>setDashboardVideoPlaying(false)} onError={()=>{setDashboardVideoPlaying(false);setBrandVideoUrl('')}} aria-label="MONET GARDEN brand film"/>:brandImageUrl?<img className="brandVideoBg" src={brandImageUrl} alt="MONET GARDEN brand visual" onError={()=>setBrandImageUrl('')}/>:<div className="brandVideoPlaceholder"><div className="brandVideoMark">MONET GARDEN SDN BHD</div><div className="brandVideoCaption">A little beauty in every bloom.</div></div>}<div className="brandVideoOverlay"><div className="brandVideoOverlayKicker">MONET GARDEN · KUCHING</div><h1>{heroGreeting},<br/><span>Monet Garden team.</span></h1><p>{heroLine}</p></div><div className="dashboardVideoClock" aria-live="off"><span>{dashboardClock.date}</span><strong>{dashboardClock.time}</strong><small>Malaysia Time · GMT+8</small>{(()=>{const h=holidayStatus();return h.today?<div className="dashboardHoliday isToday"><em>Public Holiday Today</em><b>{h.today}</b></div>:h.next?<div className="dashboardHoliday"><em>Next Public Holiday · Sarawak</em><b>{h.next.name}</b><i>{h.next.date} · {h.next.days===1?'tomorrow':`in ${h.next.days} days`}</i></div>:null})()}</div></div>{isAdmin&&videoMessage&&<div className="brandVideoAdminNote">{videoMessage}</div>}</section><div className="top dashboardSalesHeader"><div><span className="eyebrow">MONET GARDEN SDN BHD</span><div className="title">Sales Management Portal</div><div className="sub">Sales, florist operations & delivery overview</div></div></div>
 <section className="dashboardPerformancePanel section card">
  <div className="performanceHeader">
   <div>
    <span className="eyebrow">MONTHLY PERFORMANCE</span>
    <h2>Sales Overview</h2>
    <p>Florist sales and outstation sales. Local delivery is shown as an order count only.</p>
   </div>
   <div className="performancePeriod">
    <span>REPORTING PERIOD</span>
    <strong>{new Date(monthPrefix+'-01T00:00:00').toLocaleDateString('en-MY',{month:'long',year:'numeric'})}</strong>
   </div>
  </div>
  <div className="performanceHero">
   <div className="performanceHeroMain">
    <span>TOTAL SALES AMOUNT</span>
    <strong>{rm(currentMonthCombined)}</strong>
    <small>Florist sales + outstation sales · local delivery is not counted as sales</small>
   </div>
   <div className="performanceHeroStats">
    <div>
     <span>DELIVERED / COLLECTED</span>
     <strong>{rm(deliveredCollectedAmount)}</strong>
     <small>Florist Orders Completed</small>
    </div>
    <div>
     <span>AWAITING COMPLETION</span>
     <strong>{pendingOrders} {pendingOrders===1?'order':'orders'}</strong>
     <small>{rm(confirmedAmount)} in confirmed orders</small>
    </div>
   </div>
  </div>
  <div className="performanceKpiGrid">
   <div className="performanceKpi">
    <div className="performanceKpiTop"><span className="performanceKpiIcon florist"><FlowerIcon/></span><small>FLORIST SALES</small></div>
    <strong>{rm(floristSales)}</strong>
    <span>{monthOrders.length} {monthOrders.length===1?'order':'orders'} this month</span>
   </div>
   <div className="performanceKpi">
    <div className="performanceKpiTop"><span className="performanceKpiIcon outstation"><TruckIcon/></span><small>OUTSTATION SALES</small></div>
    <strong>{rm(monthOutSales)}</strong>
    <span>{outstationDelivery.length} records · {outstationBoxes} boxes</span>
   </div>
  </div>
  <div className="performanceTableHeader">
   <div><h3>Channel Breakdown</h3><p>Monthly totals by business channel</p></div>
   <span className="performanceTableNote">Cancelled records excluded</span>
  </div>
  <div className="performanceTableWrap">
   <table className="performanceTable">
    <thead><tr><th>Sales Channel</th><th>Activity</th><th>Sales Amount</th><th>Operational Summary</th></tr></thead>
    <tbody>
     <tr>
      <td><div className="performanceChannel"><span className="performanceChannelMark floristMark"><FlowerIcon/></span><div><strong>Florist Orders</strong><small>Retail & floral arrangements</small></div></div></td>
      <td><strong>{monthOrders.length}</strong><small>orders</small></td>
      <td><strong className="performanceAmount">{rm(floristSales)}</strong></td>
      <td><div className="performanceOps"><span className="performanceStatus completed">Completed · {rm(deliveredCollectedAmount)}</span><span className="performanceStatus pending">{pendingOrders} pending · {rm(confirmedAmount)}</span></div></td>
     </tr>
     <tr>
      <td><div className="performanceChannel"><span className="performanceChannelMark localMark"><PinIcon/></span><div><strong>Local Delivery</strong><small>Kuching local routes</small></div></div></td>
      <td><strong>{localDelivery.length}</strong><small>{localDelivery.length===1?'order':'orders'}</small></td>
      <td><span className="performanceNotApplicable">—</span></td>
      <td><span className="performanceStatus neutral">Order count only · not counted as sales</span></td>
     </tr>
     <tr>
      <td><div className="performanceChannel"><span className="performanceChannelMark outstationMark"><TruckIcon/></span><div><strong>Outstation Delivery</strong><small>Regional & interstate fulfilment</small></div></div></td>
      <td><strong>{outstationDelivery.length}</strong><small>records · {outstationBoxes} boxes</small></td>
      <td><strong className="performanceAmount">{rm(monthOutSales)}</strong></td>
      <td><span className="performanceStatus neutral">{outstationBoxes} boxes dispatched</span></td>
     </tr>
    </tbody>
    <tfoot><tr><td><div className="performanceChannel"><span className="performanceChannelMark totalMark"><SumIcon/></span><div><strong>Total Sales</strong><small>Florist + outstation</small></div></div></td><td><strong>{monthOrders.length + outstationDelivery.length}</strong><small>orders / records</small></td><td><strong className="performanceAmount">{rm(currentMonthCombined)}</strong></td><td><span className="performanceStatus summary">Local delivery not counted as sales</span></td></tr></tfoot>
   </table>
  </div>
 </section>
 <section className="section monthComparisonSection"><div className="sectionHead"><div><span className="eyebrow">MONTH TO DATE</span><h2>This Month vs Same Period Last Month</h2><div className="sub">{samePeriodLabel(monthPrefix)} compared with {samePeriodLabel(previousMonthPrefix)}, so a month in progress is not compared with a full month. {new Date(previousMonthPrefix+'-01T00:00:00').toLocaleDateString('en-MY',{month:'long'})} full month: {rm(previousMonthFullTotal)}.</div></div><div className="monthComparisonOverall"><strong>{rm(currentMonthCombined)}</strong><span>{dashboardMonthGrowth===null?'No previous-month baseline':`${dashboardMonthGrowth>=0?'+':''}${dashboardMonthGrowth.toFixed(1)}% vs ${samePeriodLabel(previousMonthPrefix)}`}</span></div></div><div className="monthComparisonGrid">{dashboardMonthComparison.map(x=><div className="monthComparisonCard" key={x.key}><span>{x.label}</span><strong>{rm(x.current)}</strong><small>{samePeriodLabel(previousMonthPrefix)} · {rm(x.previous)}</small><b className={x.change===null?'neutral':x.change>=0?'positive':'negative'}>{x.change===null?'No baseline':`${x.change>=0?'+':''}${x.change.toFixed(1)}%`}</b></div>)}</div></section>
<section className="section dashboardOverview">
  <div className="dashboardSectionHead"><div><span className="eyebrow">RECENT ACTIVITY</span><h2>Monthly Overview</h2><p>Latest six months · florist and outstation sales.</p></div></div>
  <div className="monthlyOverviewGrid">{monthlySales.map(row=><div className={`monthlyOverviewCard ${row.month===monthPrefix?'isCurrentMonth':''}`} key={row.month}><span>{new Date(row.month+'-01T00:00:00').toLocaleDateString('en-MY',{month:'short',year:'numeric'})}</span>{row.month===monthPrefix&&<em className="currentMonthBadge">CURRENT MONTH</em>}<div><small>Florist Sales · {activeOrders.filter(o=>(o.order_date||'').startsWith(row.month)).length} orders</small><strong>{rm(row.orders)}</strong></div><div><small>Outstation Sales · {deliverySales.filter(o=>o.status!=='cancelled'&&o.sales_area==='outstation'&&(o.order_date||'').startsWith(row.month)).length} records</small><strong>{rm(row.delivery)}</strong></div></div>)}{!monthlySales.length&&<div className="emptyState">No monthly sales records yet.</div>}</div>
  <div className="salesTrendCard">
   <div className="dashboardSectionHead"><div><span className="eyebrow">SALES TREND</span><h2>Monthly Sales Trend</h2><p>Florist and outstation sales by month. Hover or tap a month for details.</p></div><div className="chartControls"><select value={chartYear} onChange={e=>setChartYear(e.target.value)}>{Array.from(new Set([...allMonthKeys.map(x=>x.slice(0,4)),thisYear])).sort().reverse().map(y=><option key={y} value={y}>{y}</option>)}</select><div className="segmented" role="group" aria-label="Period"><button type="button" className={chartMode==='year'?'on':''} aria-pressed={chartMode==='year'} onClick={()=>setChartMode('year')}>Full Year</button><button type="button" className={chartMode==='custom'?'on':''} aria-pressed={chartMode==='custom'} onClick={()=>setChartMode('custom')}>Custom</button></div></div></div>
   {chartMode==='custom'&&<div className="chartRange"><label>From month <input type="month" value={chartFrom} onChange={e=>setChartFrom(e.target.value)}/></label><label>To month <input type="month" value={chartTo} onChange={e=>setChartTo(e.target.value)}/></label></div>}
   <SalesTrendChart rows={visibleChartRows} currentMonth={monthPrefix} dayOfMonth={now.getDate()} daysInMonth={new Date(now.getFullYear(),now.getMonth()+1,0).getDate()}/>
  </div>
  <section className="yearlySummary"><div><div className="label">Yearly Sales Report · {thisYear}</div><p>Full-year totals.</p></div><div className="yearlySummaryFigures"><div><small>Florist Orders</small><strong>{rm(annualFlorist)}</strong></div><div><small>Outstation Sales</small><strong>{rm(annualDelivery)}</strong></div><div><small>Yearly Total</small><strong>{rm(annualFlorist+annualDelivery)}</strong></div></div></section>
 </section>
 </div></Shell>}
function sortByCollection(a:any,b:any){const ad=a.collection_date||a.order_date||'9999-12-31',bd=b.collection_date||b.order_date||'9999-12-31';if(ad!==bd)return ad.localeCompare(bd);return (a.time_from||'99:99').localeCompare(b.time_from||'99:99')}
const LOGIN_POSTER='/login-poster.webp'
function Login(){const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false),[loginVideo,setLoginVideo]=useState(''),[videoPlaying,setVideoPlaying]=useState(false),[showPassword,setShowPassword]=useState(false),[resetMode,setResetMode]=useState(false),[resetMsg,setResetMsg]=useState('')
 useEffect(()=>{
  // Phones, data-saver and reduced-motion users get the still poster only (no 4 MB video download).
  const conn=(navigator as any).connection
  const skipVideo=window.matchMedia('(max-width:700px)').matches||window.matchMedia('(prefers-reduced-motion: reduce)').matches||conn?.saveData===true
  if(skipVideo)return
  let alive=true
  ;(async()=>{
   // Use the file's own upload time as the version, so the browser can cache it until an admin replaces the video.
   let version=new Date().toISOString().slice(0,10)
   try{const {data:files}=await db.storage.from('brand-videos').list('login',{limit:20});const file:any=files?.find((f:any)=>f.name==='login-video.mp4');const stamp=file?.updated_at||file?.created_at;if(stamp)version=String(new Date(stamp).getTime())}catch{}
   const {data}=db.storage.from('brand-videos').getPublicUrl('login/login-video.mp4')
   if(alive)setLoginVideo(data.publicUrl+'?v='+version)
  })()
  return()=>{alive=false}
 },[])
 async function login(e?:React.FormEvent){e?.preventDefault();if(busy)return;setMsg('');setBusy(true);const {error}=await db.auth.signInWithPassword({email:email.trim(),password});if(error)setMsg(error.message==='Invalid login credentials'?'Incorrect email or password. Please try again.':error.message);setBusy(false)}
 async function sendReset(e?:React.FormEvent){e?.preventDefault();if(busy)return;setResetMsg('');setMsg('');if(!email.trim()){setMsg('Enter your work email first.');return}setBusy(true);const {error}=await db.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin+'/reset-password'});setBusy(false);if(error)setMsg(error.message);else setResetMsg(`If ${email.trim()} has a staff account, a reset link is on its way. Check your inbox.`)}
 const lpNow=new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Kuching'}));const lpHour=lpNow.getHours();const lpGreeting=lpHour<12?'Good morning':lpHour<18?'Good afternoon':'Good evening';const lpDate=lpNow.toLocaleDateString('en-MY',{weekday:'short',day:'numeric',month:'short'})
 return <main className="loginPage"><section className="loginVisual" aria-label="MONET GARDEN floral brand"><img className="loginVisualPoster" src={LOGIN_POSTER} alt="" aria-hidden="true"/>{loginVideo&&<video className={`loginVisualVideo ${videoPlaying?"isPlaying":""}`} src={loginVideo} autoPlay muted loop playsInline preload="auto" poster={LOGIN_POSTER} onPlaying={()=>setVideoPlaying(true)} onWaiting={()=>setVideoPlaying(false)} onCanPlay={e=>{e.currentTarget.play().catch(()=>{})}} onError={()=>{setVideoPlaying(false);setLoginVideo('')}} aria-hidden="true"/>}<div className="loginVisualContent"><div className="loginBrandMark">MONET GARDEN SDN BHD · WHOLESALE &amp; RETAIL TRADE OF FLOWERS</div><h1 className="loginVisualTitle loginAnimatedTitle"><span>The art of flowers,</span><br/><em>perfectly managed and delivered.</em></h1><p className="loginVisualCopy">A considered space for our people, our flowers and every detail that brings every order to life — beautifully and on time.</p><div className="loginVisualRule"/><div className="loginVisualFoot">Thoughtfully curated · Since 2025</div></div></section><section className="loginPanel lpB"><div className="lpTop"><Image src="/logo.png" alt="MONET GARDEN logo" width={84} height={84} priority/><span className="lpDate" suppressHydrationWarning>{lpDate} · Kuching</span></div>
<div className="lpBody">{resetMode?<><span className="lpEyebrow">MONET GARDEN · PASSWORD HELP</span><h2 className="lpTitle">Reset your<br/><em>password.</em></h2><p className="lpSub">Enter your work email and we will send you a link to set a new password.</p>{msg&&<div className="loginError" role="alert">{msg}</div>}{resetMsg&&<div className="loginNotice" role="status">{resetMsg}</div>}<form className="lpForm" onSubmit={sendReset}><div className="lpField"><label htmlFor="reset-email">Email Address</label><input id="reset-email" type="email" autoComplete="username" inputMode="email" placeholder="name@monetgarden.com" value={email} onChange={e=>setEmail(e.target.value)} required/></div><div className="lpActions"><button type="button" className="lpLink" onClick={()=>{setResetMode(false);setMsg('');setResetMsg('')}}>← Back to Sign In</button><button type="submit" className="lpSubmit" disabled={busy}>{busy?'Sending…':'Send Reset Link'}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg></button></div></form></>
:<><span className="lpEyebrow">MONET GARDEN · STAFF PORTAL</span><h2 className="lpTitle" suppressHydrationWarning>{lpGreeting}.<br/><em>Let&apos;s get you in.</em></h2><p className="lpSub">Orders, deliveries and reports for the Monet Garden team.</p>{msg&&<div className="loginError" role="alert">{msg}</div>}<form className="lpForm" onSubmit={login}><div className="lpField"><label htmlFor="login-email">Email Address</label><input id="login-email" type="email" autoComplete="username" inputMode="email" placeholder="name@monetgarden.com" value={email} onChange={e=>setEmail(e.target.value)} required/></div><div className="lpField"><label htmlFor="login-password">Password</label><div className="lpPw"><input id="login-password" type={showPassword?"text":"password"} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={e=>setPassword(e.target.value)} required/><button type="button" className="lpShow" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?"Hide Password":"Show Password"}>{showPassword?"Hide":"Show"}</button></div></div><div className="lpActions"><button type="button" className="lpLink" onClick={()=>{setResetMode(true);setMsg('');setResetMsg('')}}>Forgot password?</button><button type="submit" className="lpSubmit" disabled={busy}>{busy?'Signing in…':'Sign In'}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg></button></div></form></>}</div>
<div className="lpFoot"><span>Trouble signing in? Ask the shop admin to reset your access.</span><span>MONET GARDEN SDN BHD · 202501007755 · Staff only</span></div></section></main>}
