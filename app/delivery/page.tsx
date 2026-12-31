'use client'
import {withLetterhead} from '@/lib/letterhead'
import {amount2,formatRM} from '@/lib/format'
import Shell from '@/components/Shell'
import BannerMedia from '@/components/BannerMedia'
import {useConfirm,changedFields,type FieldValue} from '@/components/ConfirmDialog'
import PeriodPicker,{defaultPeriod,periodLabel} from '@/components/PeriodPicker'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import { supabase } from '@/lib/supabase'

const db = supabase

import {LOCAL_LOCATIONS,phoneKey,nameKey,isWholesale,isLocalRetail} from '@/lib/delivery'
import {parseOrderForm,splitPhone,joinPhone,BLANK_DELIVERY_FORM} from '@/lib/orderForm'
import PhoneInput from '@/components/PhoneInput'
import LinkText,{LinksIn} from '@/components/LinkText'
const OUTSTATION_AREAS = ['Serian','Sri Aman','Sibu','Bintulu','Sarikei','Mukah','Miri']
const ITEM_OPTIONS = ['Bouquet','Stands','Wholesale Boxes','Baskets','Table Arrangements']

type Customer = { id:string; customer_name:string; phone?:string|null; address?:string|null; city?:string|null; sales_area:'local'|'outstation'; is_active:boolean }
type Driver = { id:string; driver_name:string; phone?:string|null; default_commission_rate?:number|null; is_active:boolean }
type Delivery = { id:string; order_date:string; customer_id:string; driver_id?:string|null; location:string; sales_area:'local'|'outstation'; delivery_type:'local'|'outstation'; is_wholesale?:boolean|null; delivery_quantity:number; delivery_fee:number; items?:string|null; sales_amount:number; commission:number; status:'scheduled'|'delivered'|'cancelled'; deleted_at?:string|null; address?:string|null; recipient_name?:string|null; recipient_phone?:string|null; time_from?:string|null; time_to?:string|null; customer?:Customer; driver?:Driver }

type CustomerStat = { id:string; name:string; phone:string; orders:number; sales:number; allTimeSales:number }
type DriverStat = { id:string; name:string; phone:string; localOrders:number; outstationOrders:number; boxes:number; sales:number; commission:number }
type AreaStat = { area:string; orders:number; boxes:number; sales:number }

const money=(n:number)=>formatRM(n)
const statusLabel=(s:string)=>s==='scheduled'?'Scheduled':s==='cancelled'?'Cancelled':'Delivered'
const plural=(n:number,one:string,many:string)=>`${n} ${n===1?one:many}`
// Group delivery locations typed in different ways ("SARADISE", "Saradise ", "saradise") as one place.
const areaKey=(v?:string|null)=>String(v||'Others').trim().replace(/\s+/g,' ').toUpperCase()
function groupByArea<T extends {area:string}>(rows:any[],init:(label:string)=>T,add:(acc:T,row:any)=>void):T[]{
  const map=new Map<string,{item:T;labels:Map<string,number>}>()
  rows.forEach(o=>{const raw=String(o.location||'Others').trim().replace(/\s+/g,' ')||'Others';const key=areaKey(raw);let g=map.get(key);if(!g){g={item:init(raw),labels:new Map()};map.set(key,g)}g.labels.set(raw,(g.labels.get(raw)||0)+1);add(g.item,o)})
  // Show the spelling used most often for each place (ties: the capitalised one).
  return [...map.values()].map(g=>{const label=[...g.labels.entries()].sort((a,b)=>b[1]-a[1]||Number(b[0]===b[0].toUpperCase())-Number(a[0]===a[0].toUpperCase()))[0][0];return {...g.item,area:label}})
}
const today=()=>new Date().toISOString().slice(0,10)
const clean=(v:string)=>v.trim()

function exportExcel(rows:any[], filename:string, sheet='Delivery'){
  const wb=XLSX.utils.book_new()
  const ws=XLSX.utils.json_to_sheet(rows)
  XLSX.utils.book_append_sheet(wb,ws,sheet)
  XLSX.writeFile(wb,filename)
}

export default function DeliveryPage(){
  const [user,setUser]=useState<any>(null)
  const [customers,setCustomers]=useState<Customer[]>([])
  const [drivers,setDrivers]=useState<Driver[]>([])
  const [deliveries,setDeliveries]=useState<Delivery[]>([])
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')
  const [showDelivery,setShowDelivery]=useState(false)
  const [deliveryType,setDeliveryType]=useState<'local'|'outstation'>('local')
  const [showDriver,setShowDriver]=useState(false)
  const [showCustomer,setShowCustomer]=useState(false)
  const [customerView,setCustomerView]=useState<CustomerStat|null>(null)
  const [driverView,setDriverView]=useState<DriverStat|null>(null)
  const [editingId,setEditingId]=useState<string|null>(null)
  const [viewType,setViewType]=useState<'local'|'outstation'|null>(null)
  const [recFrom,setRecFrom]=useState(()=>defaultPeriod()[0]),[recTo,setRecTo]=useState(()=>defaultPeriod()[1])
  function openRecords(t:'local'|'outstation'){setViewType(t)}
  const [form,setForm]=useState({order_date:today(),customer_id:'',driver_id:'',location:'',other_location:'',sales_area:'local' as 'local'|'outstation',delivery_type:'local' as 'local'|'outstation',delivery_quantity:'1',items:'Bouquet',other_items:'',sales_amount:'0',commission:null as string|null,delivery_fee:'15',status:'delivered' as 'scheduled'|'delivered'|'cancelled',is_wholesale:false as boolean})
  const [dx,setDx]=useState({address:'',recipient_name:'',recipient_phone:'',recipient_no_phone:false,time_from:'',time_to:'',same:true}),[pasteText,setPasteText]=useState(''),[pasteNote,setPasteNote]=useState(''),[markEmpty,setMarkEmpty]=useState(false)
  const [driverForm,setDriverForm]=useState({driver_name:'',phone:''})
  const [orderDeliveries,setOrderDeliveries]=useState<any[]>([])
  const [localFee,setLocalFee]=useState(15)
  const [outstationFee,setOutstationFee]=useState(15)
  const [localCommissionDefault,setLocalCommissionDefault]=useState(15)
  const [outstationCommissionPerBox,setOutstationCommissionPerBox]=useState(15)
  const [showCommissionSettings,setShowCommissionSettings]=useState(false)
  const [driverEditingId,setDriverEditingId]=useState<string|null>(null)
  const [customerForm,setCustomerForm]=useState({customer_name:'',phone:'',sales_area:'local' as 'local'|'outstation'}),[reportFrom,setReportFrom]=useState(today().slice(0,7)+'-01'),[reportTo,setReportTo]=useState(today()),[reportYear,setReportYear]=useState(String(new Date().getFullYear()))

  useEffect(()=>{
    db.auth.getUser().then(({data})=>{setUser(data.user);if(data.user)load()})
    const {data}=db.auth.onAuthStateChange((_e,s)=>{setUser(s?.user??null);if(s)load()})
    return()=>data.subscription.unsubscribe()
  },[])

  async function load(){
    setLoading(true)
    const [{data:c},{data:d},{data:o},{data:settings}] = await Promise.all([
      db.from('wholesale_customers').select('*').eq('is_active',true).order('customer_name'),
      db.from('drivers').select('*').eq('is_active',true).order('driver_name'),
      db.from('wholesale_orders').select('*, customer:wholesale_customers(*), driver:drivers(*)').is('deleted_at',null).order('order_date',{ascending:false}).order('created_at',{ascending:false}),
      db.from('delivery_settings').select('*').eq('id',1).maybeSingle()
    ])
    db.from('orders').select('*').eq('fulfilment','delivery').is('deleted_at',null).gte('collection_date',new Date(Date.now()-60*864e5).toISOString().slice(0,10)).then(({data})=>setOrderDeliveries(data||[]))
    setCustomers((c||[]) as Customer[])
    setDrivers((d||[]) as Driver[])
    setDeliveries((o||[]) as Delivery[])
    if(settings){setLocalFee(Number(settings.local_fee_per_address)||15);setOutstationFee(Number(settings.outstation_fee_per_box)||15);setLocalCommissionDefault(Number(settings.local_commission_per_trip ?? 15)||0);setOutstationCommissionPerBox(Number(settings.outstation_commission_per_box ?? 15)||0)}
    setLoading(false)
  }

  function setField(k:string,v:any){setForm(f=>({...f,[k]:v}))}
  function resetForm(type:'local'|'outstation'){
    setEditingId(null); setDeliveryType(type)
    setForm({order_date:today(),customer_id:'',driver_id:'',location:'',other_location:'',sales_area:type,delivery_type:type,delivery_quantity:'1',items:type==='outstation'?'Wholesale Boxes':'Bouquet',other_items:'',sales_amount:'0',commission:null,delivery_fee:type==='outstation'?String(outstationFee):String(localFee),status:'delivered',is_wholesale:type==='outstation'})
    setDx({address:'',recipient_name:'',recipient_phone:'',recipient_no_phone:false,time_from:'',time_to:'',same:true});setPasteText('');setPasteNote('');setMarkEmpty(false)
    setMessage(''); setShowDelivery(true)
  }
  function applyCustomer(id:string){
    setField('customer_id',id)
  }
  function selectType(type:'local'|'outstation'){
    setDeliveryType(type); setField('delivery_type',type); setField('sales_area',type); setField('delivery_quantity','1')
  }
  function openEdit(o:Delivery){
    const type=o.delivery_type||o.sales_area; const isOther=type==='local'?!LOCAL_LOCATIONS.includes(o.location):!OUTSTATION_AREAS.includes(o.location)
    const itemBase=(o.items||'').split(' — ')[0].replace('Wholesale Bundles','Wholesale Boxes'); const isOtherItem=!ITEM_OPTIONS.includes(itemBase)
    setEditingId(o.id); setDeliveryType(type)
    setForm({order_date:o.order_date,customer_id:o.customer_id,driver_id:o.driver_id||'',location:isOther?'Others':o.location||'',other_location:isOther?o.location:'',sales_area:type,delivery_type:type,delivery_quantity:String(o.delivery_quantity||1),items:isOtherItem?'Others':itemBase||'Bouquet',other_items:isOtherItem?(o.items||''):'',sales_amount:String(o.sales_amount||0),commission:null,delivery_fee:String(o.delivery_fee ?? localFee),status:o.status==='cancelled'?'cancelled':o.status==='scheduled'?'scheduled':'delivered',is_wholesale:isWholesale(o)})
    setDx({address:o.address||'',recipient_name:o.recipient_name||'',recipient_phone:o.recipient_phone||'',recipient_no_phone:!!o.recipient_name&&!o.recipient_phone,time_from:o.time_from||'',time_to:o.time_to||'',same:!o.recipient_name&&!o.recipient_phone});setPasteText('');setPasteNote('')
    setMessage(''); setShowDelivery(true)
  }
  const {ask,confirmChange,dialog}=useConfirm()
  const deliveryName=(o:Delivery)=>[o.customer?.customer_name||'Delivery',o.order_date,o.location].filter(Boolean).join(' · ')
  // What the open delivery form holds, in the words shown on screen, to see what was changed before it closes.
  const formRef=useRef<HTMLFormElement|null>(null),formStart=useRef<FieldValue[]>([])
  function formFields():FieldValue[]{
    const boxes=deliveryType==='outstation'||form.is_wholesale,retail=deliveryType==='local'&&!form.is_wholesale
    const customer=customers.find(c=>c.id===form.customer_id)?.customer_name||deliveries.find(o=>o.customer_id===form.customer_id)?.customer?.customer_name||''
    const driver=drivers.find(d=>d.id===form.driver_id)?.driver_name||deliveries.find(o=>o.driver_id===form.driver_id)?.driver?.driver_name||''
    return [
      ['Date',form.order_date],['Driver',driver,form.driver_id],['Customer',customer,form.customer_id],
      ['Delivery Kind',form.is_wholesale?'Wholesale Boxes':'Retail Order'],
      [deliveryType==='local'?'Location':'Area',finalLocation()||''],
      ['Delivery Address',retail?dx.address.trim():''],
      ['Time From',retail?dx.time_from.slice(0,5):''],['Time To',retail?dx.time_to.slice(0,5):''],
      ['Recipient',retail?(dx.same?'Same as customer':[dx.recipient_name,dx.recipient_phone].filter(Boolean).join(' · ')):''],
      ['Items',finalItems()||''],['Boxes',boxes?String(Number(form.delivery_quantity)||1):''],
      ...(deliveryType==='local'?[['Delivery Fee',money(Number(form.delivery_fee)||0)] as FieldValue,['Driver Commission',money(Number(commissionShown)||0)] as FieldValue]:[]),
      ['Amount',money(Number(form.sales_amount)||0)],['Status',statusLabel(form.status)],
    ]
  }
  useEffect(()=>{if(showDelivery)formStart.current=formFields()},[showDelivery])
  async function closeDelivery(){
    const changes=changedFields(formStart.current,formFields())
    if(!changes.length&&!pasteText.trim()){setShowDelivery(false);return}
    const choice=await ask(editingId
      ?{title:'Save your changes?',text:'This delivery was changed but not saved yet.',changes,actions:[{value:'discard',label:'Cancel Changes',kind:'danger'},{value:'save',label:'Confirm Save Changes',kind:'primary'}],cancelLabel:'Keep Editing'}
      :{title:'Close without saving?',text:'This new delivery has not been saved.',actions:[{value:'discard',label:'Discard Delivery',kind:'danger'}],cancelLabel:'Keep Editing'})
    if(choice==='discard')setShowDelivery(false)
    else if(choice==='save')formRef.current?.requestSubmit()
  }
  async function markDelivered(o:Delivery){
    if(!await confirmChange(deliveryName(o),[{label:'Status',from:statusLabel(o.status),to:'Delivered'}]))return
    const {error}=await db.from('wholesale_orders').update({status:'delivered'}).eq('id',o.id)
    if(error)setMessage(error.message);else{setDeliveries(x=>x.map(d=>d.id===o.id?{...d,status:'delivered'}:d));setMessage(`Marked as delivered: ${o.customer?.customer_name||'delivery'}.`)}
  }
  // Address and time come from the flower order this delivery was created from (same phone, same date).
  // Without a phone on either side the name is used, but only when one order fits, so an address is never guessed.
  function orderFor(o:Delivery){
    const phone=phoneKey(o.customer?.phone),sameDay=orderDeliveries.filter(x=>x.collection_date===o.order_date)
    if(phone)return sameDay.find(x=>phoneKey(x.customer_phone)===phone)
    const byName=sameDay.filter(x=>!phoneKey(x.customer_phone)&&nameKey(x.customer_name)&&nameKey(x.customer_name)===nameKey(o.customer?.customer_name))
    return byName.length===1?byName[0]:undefined
  }
  function fillFromPaste(){
    const p=parseOrderForm(pasteText)
    if(!Object.keys(p).some(k=>k!=='phone_text')){setPasteNote('Nothing to fill in. Paste the Delivery Form the customer sent back.');return}
    if(p.collection_date)setField('order_date',p.collection_date)
    const norm=(v?:string)=>{if(!v)return '';const sp=splitPhone(v);return joinPhone(sp.code,sp.local)}
    const rPhone=norm(p.recipient_phone),cPhone=norm(p.customer_phone)
    const same=(!p.recipient_name||!p.customer_name||p.recipient_name===p.customer_name)&&(!rPhone||!cPhone||phoneKey(rPhone)===phoneKey(cPhone))
    setDx(x=>({...x,address:p.address||x.address,time_from:p.time_from||x.time_from,time_to:p.time_to||x.time_to,recipient_name:p.recipient_name||x.recipient_name,recipient_phone:rPhone||x.recipient_phone,recipient_no_phone:!rPhone&&!x.recipient_phone&&!p.phone_text,same:(p.recipient_name||rPhone)?same:x.same}))
    // Area: the first local area named in the address
    const addr=(p.address||'').toLowerCase()
    const area=LOCAL_LOCATIONS.filter(a=>a!=='Pending').find(a=>addr.includes(a.toLowerCase()))
    if(area)setField('location',area)
    // Customer: the person who ordered (or the recipient when there is no orderer), matched by phone
    const whoPhone=cPhone||rPhone,whoName=p.customer_name||p.recipient_name||''
    const match=whoPhone?customers.find(c=>phoneKey(c.phone)&&phoneKey(c.phone)===phoneKey(whoPhone)):undefined
    let custNote=''
    if(match){setField('customer_id',match.id);custNote=` Customer: ${match.customer_name}.`}
    else if(whoName||whoPhone){setCustomerForm({customer_name:whoName,phone:whoPhone,sales_area:'local'});setShowCustomer(true);custNote=' New customer: check the details and press Save to register them.'}
    const warn=(p.collection_date_text&&!p.collection_date?` Could not read the date "${p.collection_date_text}".`:'')+(p.phone_text?` Could not read the phone number "${p.phone_text}", please check it.`:'')
    setMarkEmpty(true)
    setPasteNote(`Filled in from the form. Boxes in red still need you.${custNote}${area?'':' Please choose the Location.'} Pick the driver, then save.${warn}`)
  }
  async function copyDeliveryForm(){try{await navigator.clipboard.writeText(BLANK_DELIVERY_FORM);setPasteNote('Blank delivery form copied. Paste it into WhatsApp for the customer.')}catch{setPasteNote('Could not copy. Please copy the form by hand.')}}
  const need=(empty:boolean)=>markEmpty&&empty?' needsFill':''
  function finalLocation(){return form.location==='Others'?clean(form.other_location):form.location}
  function finalItems(){return form.items==='Others'?clean(form.other_items):form.items}
  function barPercent(value:number, rows:AreaStat[]){const max=Math.max(...rows.map(x=>x.sales),1); return Math.max(4,(value/max)*100)}

  // An edited outstation delivery keeps its saved fee until the number of boxes changes.
  function outstationFeeFor(boxes:number){const o=editingId?deliveries.find(x=>x.id===editingId):null;return o&&boxes===Number(o.delivery_quantity||1)?Number(o.delivery_fee||0):boxes*outstationFee}

  // The usual commission for what the form holds now: per box for outstation, the delivery fee for local wholesale, per trip for retail.
  function standardCommission(){return deliveryType==='outstation'?Math.max(1,Number(form.delivery_quantity)||1)*outstationCommissionPerBox:form.is_wholesale?Math.max(0,Number(form.delivery_fee)||0):localCommissionDefault}
  // An edited delivery keeps its saved commission until the figure it is based on (boxes, fee or kind) changes.
  function autoCommission(){
    const o=editingId?deliveries.find(x=>x.id===editingId):null
    if(!o||o.commission==null||isWholesale(o)!==(deliveryType==='outstation'||form.is_wholesale))return standardCommission()
    const basisChanged=deliveryType==='outstation'?Math.max(1,Number(form.delivery_quantity)||1)!==Number(o.delivery_quantity||1):form.is_wholesale&&(Number(form.delivery_fee)||0)!==Number(o.delivery_fee||0)
    return basisChanged?standardCommission():Number(o.commission)
  }
  // Local only: form.commission is null until someone types an amount, and a typed amount wins over the default. Outstation is always automatic.
  const commissionShown=(deliveryType==='local'?form.commission:null)??String(autoCommission())

  async function deleteDelivery(){
    if(!editingId)return
    if(!window.confirm('Move this delivery to Deleted History?'))return
    setSaving(true); setMessage('')
    const {error}=await db.from('wholesale_orders').update({deleted_at:new Date().toISOString()}).eq('id',editingId)
    if(error)setMessage(error.message);else{setShowDelivery(false);setEditingId(null);await load();setMessage('Delivery moved to Deleted History.')}
    setSaving(false)
  }

  async function saveDeliverySettings(){
    setSaving(true);setMessage('')
    const {error}=await db.from('delivery_settings').upsert({id:1,local_fee_per_address:Number(localFee)||0,outstation_fee_per_box:Number(outstationFee)||0,updated_at:new Date().toISOString()})
    if(error)setMessage(error.message);else setMessage('Delivery fees updated. Existing delivery records keep their original fees.')
    setSaving(false)
  }

  async function saveCommissionSettings(){
    setSaving(true);setMessage('')
    const {error}=await db.from('delivery_settings').upsert({id:1,local_commission_per_trip:Number(localCommissionDefault)||0,outstation_commission_per_box:Number(outstationCommissionPerBox)||0,updated_at:new Date().toISOString()})
    if(error)setMessage(error.message);else {setShowCommissionSettings(false);setMessage('Commission defaults updated. Existing delivery commissions are unchanged.')}
    setSaving(false)
  }

  async function saveDelivery(e:any){
    e.preventDefault(); setSaving(true); setMessage('')
    const wholesale=deliveryType==='outstation'||form.is_wholesale
    const quantity=wholesale?Math.max(1,Number(form.delivery_quantity)||1):1
    const deliveryFee=deliveryType==='outstation'?outstationFeeFor(quantity):Math.max(0,Number(form.delivery_fee)||0)
    const payload={order_date:form.order_date,customer_id:form.customer_id,driver_id:form.driver_id||null,location:finalLocation(),sales_area:deliveryType,delivery_type:deliveryType,delivery_quantity:quantity,delivery_fee:deliveryFee,items:finalItems(),sales_amount:Number(form.sales_amount)||0,commission:Math.max(0,Number(commissionShown)||0),status:form.status,...(wholesale?{is_wholesale:true}:{is_wholesale:false}),...(deliveryType==='local'&&!form.is_wholesale?{address:clean(dx.address)||null,recipient_name:dx.same?null:(clean(dx.recipient_name)||null),recipient_phone:dx.same?null:(clean(dx.recipient_phone)||null),time_from:dx.time_from||null,time_to:dx.time_to||null}:{})}
    const res=editingId?await db.from('wholesale_orders').update(payload).eq('id',editingId):await db.from('wholesale_orders').insert(payload)
    if(res.error) setMessage(/address|recipient_|time_from|time_to/.test(res.error.message)?'The new Address / Recipient columns are not in the database yet. Please run the SQL update first, then save again.':res.error.message)
    else {setShowDelivery(false);await load();setMessage(editingId?'Delivery updated.':'Delivery saved.')}
    setSaving(false)
  }

  function openNewDriver(){
    setDriverEditingId(null)
    setDriverForm({driver_name:'',phone:''})
    setMessage('')
    setShowDriver(true)
  }
  function openEditDriver(d:Driver){
    setDriverEditingId(d.id)
    setDriverForm({driver_name:d.driver_name,phone:d.phone||''})
    setMessage('')
    setShowDriver(true)
  }
  async function saveDriver(e:any){
    e.preventDefault(); setSaving(true); setMessage('')
    const payload={driver_name:clean(driverForm.driver_name),phone:clean(driverForm.phone)||null}
    const res=driverEditingId
      ?await db.from('drivers').update(payload).eq('id',driverEditingId)
      :await db.from('drivers').insert({...payload,default_commission_rate:0})
    if(res.error)setMessage(res.error.message)
    else{setShowDriver(false);setDriverEditingId(null);setDriverForm({driver_name:'',phone:''});await load();setMessage(driverEditingId?'Driver updated.':'Driver registered.')}
    setSaving(false)
  }
  async function deleteDriver(id:string,name:string){
    if(!window.confirm(`Delete driver "${name}"? The driver will be removed from the active driver list, while existing delivery records are kept.`))return
    setSaving(true);setMessage('')
    const {error}=await db.from('drivers').update({is_active:false}).eq('id',id)
    if(error)setMessage(error.message)
    else{if(driverEditingId===id){setDriverEditingId(null);setDriverForm({driver_name:'',phone:''});setShowDriver(false)}await load();setMessage('Driver deleted from the active list. Historical deliveries are kept.')}
    setSaving(false)
  }
  async function saveCustomer(e:any){
    e.preventDefault(); setSaving(true); setMessage('')
    const {data,error}=await db.from('wholesale_customers').insert({customer_name:clean(customerForm.customer_name),phone:clean(customerForm.phone)||null,sales_area:customerForm.sales_area}).select('*').single()
    if(error)setMessage(error.message);else{setShowCustomer(false);setCustomerForm({customer_name:'',phone:'',sales_area:'local'});await load();if(data)setField('customer_id',data.id);setMessage('Customer registered.')}
    setSaving(false)
  }
 
  const active=deliveries.filter(x=>x.status!=='cancelled')
  const scheduled=deliveries.filter(x=>x.status==='scheduled').sort((a,b)=>a.order_date.localeCompare(b.order_date))
  const local=active.filter(isLocalRetail)
  const outstation=active.filter(isWholesale)
  // Local retail records that may really be wholesale boxes: the customer also buys wholesale, or the name looks like a florist or shop.
  const wholesaleCustomerIds=new Set(deliveries.filter(o=>o.sales_area==='outstation'&&o.customer_id).map(o=>o.customer_id))
  const shopName=/florist|floral|flower|fleur|bloom|petal|garden|enterprise|trading|sdn|bhd|shop|store|boutique|event|deco/i
  const maybeWholesale=local.filter(o=>wholesaleCustomerIds.has(o.customer_id)||shopName.test(o.customer?.customer_name||'')).sort((a,b)=>(b.order_date||'').localeCompare(a.order_date||''))
  const [reviewOpen,setReviewOpen]=useState(false),[reviewBoxes,setReviewBoxes]=useState<Record<string,string>>({}),[reviewBusy,setReviewBusy]=useState('')
  async function markWholesale(o:Delivery){
    const boxes=Math.max(1,Number(reviewBoxes[o.id]??o.delivery_quantity??1)||1)
    if(!await confirmChange(deliveryName(o),[{label:'Delivery Kind',from:'Retail Order',to:`Wholesale · ${plural(boxes,'box','boxes')}`}]))return
    setReviewBusy(o.id)
    const {error}=await db.from('wholesale_orders').update({is_wholesale:true,delivery_quantity:boxes,commission:Number(o.delivery_fee||0)}).eq('id',o.id)
    setReviewBusy('')
    if(error){setMessage(error.message.includes('is_wholesale')?'Run the wholesale set-up SQL in Supabase first, then try again.':error.message);return}
    setDeliveries(x=>x.map(d=>d.id===o.id?{...d,is_wholesale:true,delivery_quantity:boxes,commission:Number(o.delivery_fee||0)}:d))
    setMessage(`${o.customer?.customer_name||'Delivery'} on ${o.order_date} is now wholesale: ${boxes} ${boxes===1?'box':'boxes'}.`)
  }
  const recRows=(viewType==='outstation'?outstation:local).filter(o=>(!recFrom||o.order_date>=recFrom)&&(!recTo||o.order_date<=recTo))
  const localCommission=local.reduce((s,x)=>s+Number(x.commission||0),0)
  const outCommission=outstation.reduce((s,x)=>s+Number(x.commission||0),0)
  const localSales=local.reduce((s,x)=>s+Number(x.sales_amount||0),0)
  const outSales=outstation.reduce((s,x)=>s+Number(x.sales_amount||0),0)
  const totalBoxes=outstation.reduce((s,x)=>s+Number(x.delivery_quantity||0),0)
  const selectedMonth=reportFrom.slice(0,7)||today().slice(0,7)
  const monthRows=active.filter(o=>(o.order_date||'').slice(0,7)===selectedMonth)
  const recentMonthDeliveries=[...monthRows].sort((a,b)=>(b.order_date||'').localeCompare(a.order_date||''))
  const reportDeliveries=monthRows
  const reportLocal=reportDeliveries.filter(isLocalRetail)
  const reportOutstation=reportDeliveries.filter(isWholesale)
  const reportLocalSales=reportLocal.reduce((s,o)=>s+Number(o.sales_amount||0),0)
  const availableReportYears=Array.from(new Set(deliveries.map(o=>(o.order_date||'').slice(0,4)).filter(Boolean))).sort().reverse()
  const yearlyLocalOrders=active.filter(o=>isLocalRetail(o)&&(o.order_date||'').startsWith(reportYear)).length
  const yearlyOutstationBoxes=active.filter(o=>isWholesale(o)&&(o.order_date||'').startsWith(reportYear)).reduce((s,o)=>s+Number(o.delivery_quantity||0),0)
  const yearlyLocalSales=active.filter(o=>isLocalRetail(o)&&(o.order_date||'').startsWith(reportYear)).reduce((s,o)=>s+Number(o.sales_amount||0),0)
  const yearlyOutstationSales=active.filter(o=>isWholesale(o)&&(o.order_date||'').startsWith(reportYear)).reduce((s,o)=>s+Number(o.sales_amount||0),0)
  const reportOutstationSales=reportOutstation.reduce((s,o)=>s+Number(o.sales_amount||0),0)
  const reportMonthly=[{month:selectedMonth,local:reportLocalSales,outstation:reportOutstationSales,localCount:reportLocal.length,outstationCount:reportOutstation.length}]

  const reportLocalAreas=useMemo(()=>groupByArea(reportLocal,(area)=>({area,orders:0,sales:0}),(a,o)=>{a.orders++}).sort((a,b)=>b.orders-a.orders||a.area.localeCompare(b.area)),[reportLocal])
  const reportOutstationAreas=useMemo(()=>groupByArea(reportOutstation,(area)=>({area,boxes:0,sales:0}),(a,o)=>{a.boxes+=Number(o.delivery_quantity||0);a.sales+=Number(o.sales_amount||0)}).sort((a,b)=>b.sales-a.sales||a.area.localeCompare(b.area)),[reportOutstation])

  const localAreaStats=useMemo<AreaStat[]>(()=>{
    return groupByArea<AreaStat>(local,(area)=>({area,orders:0,boxes:0,sales:0}),(a,o)=>{a.orders++;a.sales+=Number(o.sales_amount||0)}).sort((a,b)=>b.sales-a.sales || a.area.localeCompare(b.area))
  },[deliveries])

  const outstationAreaStats=useMemo<AreaStat[]>(()=>{
    return groupByArea<AreaStat>(outstation,(area)=>({area,orders:0,boxes:0,sales:0}),(a,o)=>{a.orders++;a.boxes+=Number(o.delivery_quantity||0);a.sales+=Number(o.sales_amount||0)}).sort((a,b)=>b.sales-a.sales || a.area.localeCompare(b.area))
  },[deliveries])

  const customerStats=useMemo<CustomerStat[]>(()=>{
    const map:Record<string,CustomerStat>={}
    customers.forEach(c=>{map[c.id]={id:c.id,name:c.customer_name,phone:c.phone||'',orders:0,sales:0,allTimeSales:0}})
    active.forEach(o=>{const id=o.customer_id;if(!map[id])map[id]={id,name:o.customer?.customer_name||'Unknown',phone:o.customer?.phone||'',orders:0,sales:0,allTimeSales:0};map[id].allTimeSales+=Number(o.sales_amount||0)})
    reportDeliveries.forEach(o=>{const id=o.customer_id;if(!map[id])map[id]={id,name:o.customer?.customer_name||'Unknown',phone:o.customer?.phone||'',orders:0,sales:0,allTimeSales:0};map[id].orders++;map[id].sales+=Number(o.sales_amount||0)})
    return Object.values(map).sort((a,b)=>b.sales-a.sales || a.name.localeCompare(b.name))
  },[reportDeliveries,customers,active])

  const driverStats=useMemo<DriverStat[]>(()=>{
    const map:Record<string,DriverStat>={}
    drivers.forEach(d=>{map[d.id]={id:d.id,name:d.driver_name,phone:d.phone||'',localOrders:0,outstationOrders:0,boxes:0,sales:0,commission:0}})
    active.forEach(o=>{if(!o.driver_id)return;const d=o.driver;const id=o.driver_id;if(!map[id])map[id]={id,name:d?.driver_name||'Unknown',phone:d?.phone||'',localOrders:0,outstationOrders:0,boxes:0,sales:0,commission:0};if(isLocalRetail(o))map[id].localOrders++;else{map[id].outstationOrders++;map[id].boxes+=Number(o.delivery_quantity||0);map[id].sales+=Number(o.sales_amount||0)}map[id].commission+=Number(o.commission||0)})
    return Object.values(map).sort((a,b)=>b.commission-a.commission || a.name.localeCompare(b.name))
  },[deliveries,drivers])

  const outstationMonths=useMemo(()=>Array.from(new Set(outstation.map(o=>(o.order_date||'').slice(0,7)).filter(Boolean))).sort().reverse(),[outstation])
  const [top3Month,setTop3Month]=useState(today().slice(0,7))
  useEffect(()=>{if(outstationMonths.length&&!outstationMonths.includes(top3Month))setTop3Month(outstationMonths[0]||'')},[outstationMonths,top3Month])
  const top3OutstationCustomers=useMemo(()=>{const map:Record<string,{id:string;name:string;orders:number;boxes:number;sales:number;allTimeSales:number}>={};outstation.forEach(o=>{const id=o.customer_id;if(!map[id])map[id]={id,name:o.customer?.customer_name||'Unknown',orders:0,boxes:0,sales:0,allTimeSales:0};map[id].allTimeSales+=Number(o.sales_amount||0);if((o.order_date||'').slice(0,7)===top3Month){map[id].orders++;map[id].boxes+=Number(o.delivery_quantity||0);map[id].sales+=Number(o.sales_amount||0)}});return Object.values(map).filter(x=>x.orders>0).sort((a,b)=>b.sales-a.sales||b.orders-a.orders).slice(0,3)},[outstation,top3Month])
  const top3MonthSales=outstation.filter(o=>(o.order_date||'').slice(0,7)===top3Month).reduce((n,o)=>n+Number(o.sales_amount||0),0)

  const editing=editingId?deliveries.find(o=>o.id===editingId):undefined
  const [monthType,setMonthType]=useState<'local'|'outstation'>('local')
  const monthList=recentMonthDeliveries.filter(monthType==='local'?isLocalRetail:isWholesale)
  const customerDeliveries=customerView?active.filter(o=>o.customer_id===customerView.id):[]
  const driverDeliveries=driverView?active.filter(o=>o.driver_id===driverView.id):[]

  function deliveryRows(rows:Delivery[]){return rows.map(o=>({
    Date:o.order_date,Customer:o.customer?.customer_name||'',Phone:o.customer?.phone||'',Driver:o.driver?.driver_name||'',Area:o.location,Items:o.items||'',Boxes:isWholesale(o)?o.delivery_quantity:'','Delivery Fee':Number(o.delivery_fee||0),'Sales Amount':Number(o.sales_amount||0),Status:o.status
  }))}
  function exportLocal(){exportExcel(deliveryRows(local),'monet-garden-local-delivery.xlsx','Local Delivery')}
  function exportOutstation(){exportExcel(deliveryRows(outstation),'monet-garden-wholesale-boxes.xlsx','Wholesale Boxes')}
  function exportDrivers(){const wb=XLSX.utils.book_new();const summary=driverStats.map(x=>({Driver:x.name,Phone:x.phone,'Total Local Delivery Orders':x.localOrders,'Total Wholesale Boxes':x.boxes,'Wholesale Sales (RM)':x.sales,'Commission (RM)':x.commission}));XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(summary.length?summary:[{Driver:'No drivers'}]),'Driver Summary');for(const d of driverStats){const rows=driverDeliveriesFor(d.id).map(o=>({Date:o.order_date,Customer:o.customer?.customer_name||'',Phone:o.customer?.phone||'',Type:isWholesale(o)?(o.sales_area==='local'?'Local Wholesale':'Outstation Wholesale'):'Local Retail',Area:o.location,Items:o.items||'',Boxes:isWholesale(o)?o.delivery_quantity:'','Sales Amount (RM)':Number(o.sales_amount||0),'Delivery Fee (RM)':Number(o.delivery_fee||0),'Commission (RM)':Number(o.commission||0),Status:o.status}));const ws=XLSX.utils.json_to_sheet(rows.length?rows:[{Date:'No delivery records'}]);const safe=(d.name||'Driver').replace(/[\\\/?*\[\]:]/g,' ').trim().slice(0,27)||'Driver';let name=`Driver - ${safe}`,i=2;while(wb.SheetNames.includes(name)){name=`Driver - ${safe.slice(0,24)} ${i++}`}XLSX.utils.book_append_sheet(wb,ws,name)}XLSX.writeFile(wb,'monet-garden-driver-commission.xlsx')}
  function esc(v:any){return String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
  function printTable(title:string, rows:any[], columns:string[]){
    const w=window.open('','_blank','width=1100,height=760'); if(!w)return
    const head=columns.map(c=>`<th>${esc(c)}</th>`).join('')
    const grouped=new Map<string,any[]>()
    rows.forEach(r=>{const driver=String(r.Driver||'Unassigned Driver');if(!grouped.has(driver))grouped.set(driver,[]);grouped.get(driver)!.push(r)})
    const total=rows.reduce((sum,r)=>sum+Number(r['Driver Commission']||0),0)
    const sections=[...grouped.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([driver,items])=>{
      const body=items.map(r=>`<tr>${columns.map(c=>`<td>${esc((r as Record<string, unknown>)[c])}</td>`).join('')}</tr>`).join('')
      const subtotal=items.reduce((sum,r)=>sum+Number(r['Driver Commission']||0),0)
      return `<h2>${esc(driver)}</h2><table><thead><tr>${head}</tr></thead><tbody>${body}<tr class="subtotal"><td colspan="9">${esc(driver)} TOTAL COMMISSION</td><td>RM ${amount2(subtotal)}</td><td></td></tr></tbody></table>`
    }).join('')
    w.document.write(withLetterhead(`<!doctype html><html><head><title>MONET GARDEN - ${esc(title)}</title><style>*{box-sizing:border-box}body{font-family:Arial,sans-serif;padding:18px;color:#222;margin:0}h1{font-size:18px;line-height:1.2;margin:0 0 5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}h2{font-size:12px;margin:14px 0 6px;page-break-after:avoid}p{color:#666;font-size:10px;margin:0 0 12px}table{border-collapse:collapse;width:100%;table-layout:fixed;font-size:8px;margin-bottom:10px;page-break-inside:auto}th,td{border:1px solid #ccc;padding:4px 5px;text-align:left;overflow-wrap:anywhere}th{background:#f5f5f5;font-size:7.5px}.subtotal td{font-weight:700;background:#fafafa}.grand{margin-top:14px;padding:10px;border:2px solid #333;text-align:right;font-size:14px;font-weight:700}@page{size:A4 landscape;margin:10mm}@media print{body{padding:0}h2{break-after:avoid}}</style></head><body><h1>MONET GARDEN — ${esc(title)}</h1><p>Printed ${new Date().toLocaleString()} · ${rows.length} delivery records</p>${sections||'<p>No delivery records.</p>'}<div class="grand">GRAND TOTAL DRIVER COMMISSION: RM ${amount2(total)}</div></body></html>`,`${title}`))
    w.document.close(); w.focus(); setTimeout(()=>{w.print()},500)
  }
  function printDeliveryReport(title:string, rows:Delivery[]){printTable(title,deliveryRows(rows),['Date','Customer','Phone','Driver','Area','Items','Boxes','Delivery Fee','Sales Amount' ,'Status'])}
  function printDriverReport(d:DriverStat){
    const records=driverDeliveriesFor(d.id)
    const rows=deliveryRows(records)
    const columns=['Date','Customer','Phone','Driver','Area','Items','Boxes','Delivery Fee','Sales Amount','Status']
    const totalCommission=records.reduce((sum,o)=>sum+(Number.isFinite(Number(o.commission))?Number(o.commission):0),0)
    const w=window.open('','_blank','width=1100,height=760'); if(!w)return
    const head=columns.map(c=>`<th>${esc(c)}</th>`).join('')
    const body=rows.map(r=>`<tr>${columns.map(c=>`<td>${esc((r as Record<string, unknown>)[c])}</td>`).join('')}</tr>`).join('')
    w.document.write(withLetterhead(`<!doctype html><html><head><meta charset="utf-8"><title>MONET GARDEN - ${esc(d.name)} Driver Delivery Report</title><style>*{box-sizing:border-box}body{font-family:Arial,sans-serif;padding:18px;color:#222;margin:0}h1{font-size:18px;line-height:1.2;margin:0 0 5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}.meta{color:#666;font-size:10px;margin:0 0 12px}table{border-collapse:collapse;width:100%;table-layout:fixed;font-size:8.5px}th,td{border:1px solid #ccc;padding:4px 5px;text-align:left;overflow-wrap:anywhere}th{background:#f5f5f5;font-size:8px}.total{margin-top:14px;padding:10px 12px;border:1px solid #ccc;background:#fafafa;text-align:right;font-size:14px;font-weight:700}.total span{margin-left:20px}@page{size:A4 landscape;margin:10mm}@media print{body{padding:0}h1{font-size:17px}}</style></head><body><h1>MONET GARDEN — ${esc(d.name)} — DRIVER DELIVERY REPORT</h1><p class="meta">Printed ${new Date().toLocaleString()} · ${records.length} delivery records</p><table><thead><tr>${head}</tr></thead><tbody>${body||`<tr><td colspan="${columns.length}">No delivery records.</td></tr>`}</tbody></table><div class="total">Total Driver Commission <span>RM ${amount2(totalCommission)}</span></div></body></html>`,`${d.name} Driver Delivery Report`))
    w.document.close(); w.focus(); setTimeout(()=>{w.print()},500)
  }
  function driverDeliveriesFor(id:string){return active.filter(o=>o.driver_id===id)}

  const editCell=(o:Delivery)=><td className="editCell"><button type="button" className="btn" aria-label={`Edit delivery for ${o.customer?.customer_name||'customer'} on ${o.order_date}`} onClick={()=>openEdit(o)}>Edit</button></td>

  if(!user)return <main style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:20}}><div className="card" style={{width:'min(430px,100%)',textAlign:'center'}}><Image src="/logo.png" alt="MONET GARDEN" width={145} height={145} className="logo"/><h1>Monet Garden</h1><Link className="btn primary" href="/">Back to Sign In</Link></div></main>

  return <Shell active="Delivery"><div className="main deliveryPrintRoot">
      <header className="top pageBanner deliveryBanner"><BannerMedia focus="center 70%" page="delivery"/><div><div className="title">Delivery</div><div className="sub">Retail deliveries around Kuching and wholesale boxes, local and outstation.</div></div><div className="deliveryTopActions bannerActions"><button className="primary" onClick={()=>resetForm('local')}>+ New Local Delivery Order</button><button className="primary" onClick={()=>resetForm('outstation')}>+ New Outstation Delivery Order</button><Link className="btn bannerAside" href="/delivery/deleted">Deleted History</Link></div></header>
      {message&&<div className="notice">{message}</div>}
      <section className="section card upcomingDeliveries"><div className="sectionHead"><div><h2>Scheduled Deliveries{scheduled.length>0&&<span className="headCount">{scheduled.length}</span>}</h2><div className="sub">Deliveries not yet marked as delivered, earliest first. Mark each one when it arrives.</div></div></div>
        {scheduled.length?<div className="upcomingDeliveryList">{scheduled.map(o=>{const ord=orderFor(o);const when=o.order_date<today()?'overdue':o.order_date===today()?'today':'later';return <article key={o.id} className={`upcomingDelivery is-${when}`}>
          <div className="upcomingWhen"><b>{when==='today'?'Today':new Date(o.order_date+'T00:00').toLocaleDateString('en-MY',{weekday:'short',day:'numeric',month:'short'})}</b><span>{when==='overdue'?'Overdue':ord?.time_from?`${String(ord.time_from).slice(0,5)}${ord.time_to?'–'+String(ord.time_to).slice(0,5):''}`:(o.sales_area==='outstation'?'Outstation':'Any Time')}</span></div>
          <div className="upcomingInfo"><strong>{o.customer?.customer_name||'—'}</strong><span>{[o.customer?.phone,o.location,o.items].filter(Boolean).join(' · ')}</span>{(()=>{const rn=o.recipient_name||(ord?.recipient_name&&(ord.recipient_name!==ord.customer_name||phoneKey(ord.recipient_phone)!==phoneKey(ord.customer_phone))?ord.recipient_name:''),rp=o.recipient_name||o.recipient_phone?o.recipient_phone:(rn?ord?.recipient_phone:'');const addr=o.address||ord?.address;const tf=o.time_from||'',tt=o.time_to||'';return <>{rn&&<span className="upcomingRecipient">Recipient: {[rn,rp].filter(Boolean).join(' · ')}</span>}{(tf||tt)&&<span>Time: {[tf.slice(0,5),tt.slice(0,5)].filter(Boolean).join(' – ')}</span>}{addr?<span className="upcomingAddress"><LinkText text={addr}/></span>:(ord||isLocalRetail(o))&&<span className="pendingBadge">Address pending</span>}</>})()}<span>{o.driver?.driver_name?`Driver: ${o.driver.driver_name}`:'No driver yet'}</span></div>
          <div className="upcomingActions"><button className="primary" onClick={()=>markDelivered(o)}>Mark Delivered</button><button className="btn" onClick={()=>openEdit(o)}>Edit</button></div></article>})}</div>:<div className="emptyState">Nothing scheduled. Orders saved with Delivery appear here until they are marked as delivered.</div>}
      </section>
      <section className="deliveryMonthlyHighlights"><div className="deliveryMonthlyHighlight"><span>This Month · Local Retail Delivery</span><strong>{plural(local.filter(o=>(o.order_date||'').startsWith(today().slice(0,7))).length,'order','orders')}</strong><small>Order count only · not counted as sales</small></div><div className="deliveryMonthlyHighlight"><span>This Month · Wholesale Boxes</span><strong>{money(outstation.filter(o=>(o.order_date||'').startsWith(today().slice(0,7))).reduce((s,o)=>s+Number(o.sales_amount||0),0))}</strong><small>{outstation.filter(o=>(o.order_date||'').startsWith(today().slice(0,7))).length} delivery records</small></div></section>
      <section className="deliveryMonthlyReport card"><div className="sectionHead"><div><h2>Monthly Delivery Records</h2><div className="sub">Choose a month to view its local and outstation deliveries. Press Edit to change one.</div></div><div className="dateRangeControls"><label>Month <input type="month" value={selectedMonth} onChange={e=>{setReportFrom(e.target.value+'-01');setReportTo(e.target.value+'-31')}}/></label><button className="btn" onClick={()=>{setReportFrom(today().slice(0,7)+'-01');setReportTo(today())}}>This Month</button></div></div><div className="deliveryMonthlyTotals"><div><small>Local Retail Orders · Selected Dates</small><strong>{reportLocal.length}</strong></div><div><small>Wholesale Sales · Selected Dates</small><strong>{money(reportOutstationSales)}</strong></div></div><div className="tableWrap"><table className="table"><thead><tr><th>Month</th><th>Local Retail Orders</th><th>Wholesale Deliveries</th><th>Wholesale Sales</th></tr></thead><tbody>{reportMonthly.map(m=><tr key={m.month}><td>{new Date(Number(m.month.slice(0,4)),Number(m.month.slice(5,7))-1,1).toLocaleDateString('en-MY',{month:'long',year:'numeric'})}</td><td>{m.localCount}</td><td>{m.outstationCount}</td><td>{money(m.outstation)}</td></tr>)}{!reportMonthly.length&&<tr><td colSpan={4}>No delivery records in selected date range.</td></tr>}</tbody></table></div><div className="sub">Local retail delivery is counted by orders only. Wholesale boxes, local and outstation, are counted as sales.</div>
        <div className="monthRecordsHead"><div className="segmented" role="group" aria-label="Delivery type"><button type="button" aria-pressed={monthType==='local'} className={monthType==='local'?'on':''} onClick={()=>setMonthType('local')}>Local Retail ({reportLocal.length})</button><button type="button" aria-pressed={monthType==='outstation'} className={monthType==='outstation'?'on':''} onClick={()=>setMonthType('outstation')}>Wholesale / Outstation ({reportOutstation.length})</button></div></div>
        <div className="tableWrap monthRecords"><table className="table"><thead><tr><th>Date</th><th>Customer</th><th>{monthType==='local'?'Location':'Area'}</th><th>Items</th><th>Driver</th>{monthType==='outstation'&&<><th>Boxes</th><th>Sales</th></>}<th>Delivery Fee</th><th>Status</th><th aria-label="Actions"></th></tr></thead><tbody>{monthList.map(o=><tr key={o.id}><td>{o.order_date}</td><td>{o.customer?.customer_name||'—'}</td><td>{o.location}{monthType==='outstation'&&o.sales_area==='local'?' (Local)':''}</td><td>{o.items||'—'}</td><td>{o.driver?.driver_name||'—'}</td>{monthType==='outstation'&&<><td>{o.delivery_quantity}</td><td>{money(o.sales_amount)}</td></>}<td>{money(o.delivery_fee)}</td><td><span className={`deliveryStatus is-${o.status}`}>{statusLabel(o.status)}</span></td>{editCell(o)}</tr>)}{!monthList.length&&<tr><td colSpan={10}><div className="emptyState">No {monthType==='local'?'local retail':'wholesale or outstation'} deliveries this month.</div></td></tr>}</tbody></table></div></section>
      <section className="deliveryYearlyReport"><div><div className="eyebrow">Yearly Delivery Report</div><h2>Annual Delivery Summary</h2><p>Local retail delivery is shown as an order count. Wholesale boxes, local and outstation, are counted as sales.</p></div><select value={reportYear} onChange={e=>setReportYear(e.target.value)}>{(availableReportYears.includes(String(new Date().getFullYear()))?availableReportYears:[String(new Date().getFullYear()),...availableReportYears]).map(y=><option key={y} value={y}>{y}</option>)}</select><div className="deliveryYearlyFigures"><div><small>Local Retail Orders</small><strong>{yearlyLocalOrders}</strong></div><div><small>Wholesale Sales</small><strong>{money(yearlyOutstationSales)}</strong></div><div><small>Wholesale Boxes</small><strong>{yearlyOutstationBoxes}</strong></div></div></section>


      <section className="section card top3DashboardCard"><div className="sectionHead"><div><h2>Top Wholesale Customers</h2><div className="sub">Top three customers ranked by monthly wholesale sales, local and outstation.</div></div><label className="monthSelectWrap"><span>Reporting Month</span><select className="monthSelect" value={top3Month} onChange={e=>setTop3Month(e.target.value)} disabled={!outstationMonths.length}>{outstationMonths.length?outstationMonths.map(m=><option key={m} value={m}>{new Date(Number(m.slice(0,4)),Number(m.slice(5,7))-1,1).toLocaleDateString('en-MY',{month:'long',year:'numeric'})}</option>):<option value="">No months</option>}</select></label></div><div className="top3CustomerShowcase">{top3OutstationCustomers.map((c,i)=><div className={`top3CustomerFeature rank-${i+1}`} key={c.id}><div className="top3CustomerFeatureRank">{String(i+1).padStart(2,'0')}</div><div className="top3CustomerFeatureInfo"><span>{i===0?'TOP CUSTOMER':i===1?'SECOND':'THIRD'} · {top3MonthSales?((c.sales/top3MonthSales)*100).toFixed(1):'0.0'}% SHARE</span><strong>{c.name}</strong><small>{plural(c.orders,'order','orders')} · {plural(c.boxes,'box','boxes')}</small><small className="top3Lifetime">Lifetime wholesale sales · {money(c.allTimeSales)}</small></div><b>{money(c.sales)}</b><div className="top3CustomerShareTrack"><i style={{width:`${Math.max(5,(c.sales/Math.max(top3MonthSales,1))*100)}%`}}/></div></div>)}{!top3OutstationCustomers.length&&<div className="emptyState">No wholesale sales for this month.</div>}</div></section>

      <section className="section analyticsGrid">
        <div className="card analyticsCard"><div className="sectionHead"><div><h2>Local Delivery Location by Month</h2><div className="sub">Number of local delivery orders per location for the selected dates.</div></div><Link className="btn" href="/delivery-report">Report</Link></div><div className="analyticsSummary"><div><span className="groupLabel">Delivery Orders</span><strong>{reportLocal.length}</strong></div><div><span className="groupLabel">Locations</span><strong>{reportLocalAreas.length}</strong></div></div><div className="analyticsBars">{reportLocalAreas.map(a=><div className="analyticsRow" key={a.area}><div className="analyticsLabel"><span>{a.area}</span><b>{plural(a.orders,'order','orders')}</b></div><div className="analyticsTrack"><span style={{width:`${Math.max(4,(a.orders/Math.max(...reportLocalAreas.map(x=>x.orders),1))*100)}%`}} /></div></div>)}{!reportLocalAreas.length&&<div className="emptyState">No local deliveries in selected dates.</div>}</div><div className="localAreaHeatmap"><div className="localAreaHeatmapHead"><strong>Area Activity Heatmap</strong><span>Volume by delivery orders</span></div><div className="localAreaHeatmapGrid">{[...reportLocalAreas].sort((a,b)=>b.orders-a.orders).slice(0,10).map(a=>{const intensity=reportLocalAreas.length?Math.max(0.12,Number(a.orders)/Math.max(...reportLocalAreas.map(x=>x.orders),1)*0.62):0.12;return <div className="localAreaHeatTile" key={a.area} style={{backgroundColor:`rgba(118,31,45,${intensity})`}}><strong>{a.area}</strong><span>{a.orders} {a.orders===1?'order':'orders'}</span></div>})}{!reportLocalAreas.length&&<div className="sub">No location activity for the selected dates.</div>}</div></div></div>
        <div className="card analyticsCard"><div className="sectionHead"><div><h2>Wholesale Sales by Area</h2><div className="sub">Performance within the selected date range above.</div></div><Link className="btn" href="/delivery-report">Report</Link></div><div className="analyticsSummary"><div><span className="groupLabel">Selected Sales</span><strong>{money(reportOutstationSales)}</strong></div><div><span className="groupLabel">Boxes</span><strong>{reportOutstation.reduce((sum,o)=>sum+Number(o.delivery_quantity||0),0)}</strong></div><div><span className="groupLabel">Delivery Records</span><strong>{reportOutstation.length}</strong></div></div><div className="analyticsBars">{reportOutstationAreas.map(a=><div className="analyticsRow" key={a.area}><div className="analyticsLabel"><span>{a.area} · {plural(a.boxes,'box','boxes')}</span><b>{money(a.sales)}</b></div><div className="analyticsTrack"><span style={{width:`${barPercent(a.sales,reportOutstationAreas as any)}%`}} /></div></div>)}{!reportOutstationAreas.length&&<div className="emptyState">No wholesale sales in selected dates.</div>}</div></div>
      </section>



      <section className="section card">
        <div className="sectionHead"><div><h2>Delivery Fee Settings</h2><div className="sub">New deliveries use these rates. Existing delivery records keep their saved fee.</div></div><button className="primary" onClick={saveDeliverySettings} disabled={saving}>Save Fee Settings</button></div>
        <div className="form"><div className="field"><label>Local Fee / Address (RM)</label><input type="number" min="0" step="0.01" value={localFee} onChange={e=>setLocalFee(Number(e.target.value))}/></div><div className="field"><label>Outstation Fee / Box (RM)</label><input type="number" min="0" step="0.01" value={outstationFee} onChange={e=>setOutstationFee(Number(e.target.value))}/></div></div><p className="sub">Driver commission rates are managed in Driver Portal to avoid duplicate settings.</p>
      </section>



      <section className="section card deliveryCustomersSection"><div className="sectionHead"><div><h2>Customer Performance</h2><div className="sub">Monthly customer order activity and sales. Select any customer to view their delivery history.</div></div><button className="btn" onClick={()=>setShowCustomer(true)}>+ New Customer</button></div><div className="deliveryCustomerGrid">{customerStats.slice(0,16).map(c=><button type="button" className="deliveryCustomerCard" key={c.id} onClick={()=>setCustomerView(c)}><span className="deliveryCustomerTitle">{c.name}</span><span className="deliveryCustomerMeta">{c.orders} {c.orders===1?'order':'orders'}</span><span className="deliveryCustomerSales">{money(c.sales)}</span><span className="deliveryCustomerMeta">Lifetime · {money(c.allTimeSales)}</span><span className="deliveryCustomerHint">View customer history →</span></button>)}{!customerStats.length&&<div className="emptyState">No delivery sales for this month.</div>}</div></section>



      {maybeWholesale.length>0&&<section className="section card wholesaleReview">
        <div className="sectionHead"><div><h2>Local Records That May Be Wholesale</h2><div className="sub">{maybeWholesale.length} local {maybeWholesale.length===1?'delivery is':'deliveries are'} saved as retail, but the customer also buys wholesale or looks like a shop. Mark the ones that were boxes.</div></div><button className="btn" onClick={()=>setReviewOpen(v=>!v)}>{reviewOpen?'Hide':'Review'} ({maybeWholesale.length})</button></div>
        {reviewOpen&&<div className="tableWrap"><table className="table"><thead><tr><th>Date</th><th>Customer</th><th>Location</th><th>Items</th><th>Amount</th><th>Boxes</th><th></th></tr></thead><tbody>{maybeWholesale.map(o=><tr key={o.id}><td>{o.order_date}</td><td>{o.customer?.customer_name||'—'}{wholesaleCustomerIds.has(o.customer_id)&&<small className="reviewHint">Also has outstation orders</small>}</td><td>{o.location}</td><td>{o.items||'—'}</td><td>{money(o.sales_amount)}</td><td><input aria-label={`Boxes for ${o.customer?.customer_name||'delivery'} on ${o.order_date}`} className="reviewBoxes" type="number" min="1" step="1" value={reviewBoxes[o.id]??String(o.delivery_quantity||1)} onChange={e=>setReviewBoxes(x=>({...x,[o.id]:e.target.value}))}/></td><td><button className="primary" disabled={reviewBusy===o.id} onClick={()=>markWholesale(o)}>{reviewBusy===o.id?'Saving…':'Mark as Wholesale'}</button></td></tr>)}</tbody></table><p className="sub reviewNote">Marking sets the record to wholesale, saves the boxes, adds its amount to wholesale sales and sets driver commission to boxes × RM {Number(outstationCommissionPerBox).toFixed(2)}. Records you leave stay as retail.</p></div>}
      </section>}
      <section className="deliveryCombined card">
        <div className="sectionHead"><div><h2>Delivery Histories</h2><div className="sub">Open the records for any month or custom dates, then print or export to Excel.</div></div><div className="deliveryCombinedActions"><button className="primary" onClick={()=>openRecords('local')}>View Records</button></div></div>
        <div className="deliveryCombinedGrid">
          <div className="deliveryCombinedType"><div className="deliveryCombinedIcon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg></div><div><span className="eyebrow">Local Retail Delivery</span><h3>{local.length} <small>records</small></h3><p>Trips and delivery areas.</p></div><div className="deliveryCombinedFooter"><button className="btn" onClick={()=>openRecords('local')}>View Local Records</button></div></div>
          <div className="deliveryCombinedType"><div className="deliveryCombinedIcon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m3 7 9-4 9 4-9 4-9-4Z"/><path d="M3 7v10l9 4 9-4V7M12 11v10"/></svg></div><div><span className="eyebrow">Wholesale Boxes</span><h3>{totalBoxes} <small>boxes · {plural(outstation.length,'delivery','deliveries')}</small></h3><p>Local and outstation box deliveries and sales.</p></div><div className="deliveryCombinedFooter"><button className="btn" onClick={()=>openRecords('outstation')}>View Wholesale Records</button></div></div>
        </div>
      </section>

      {viewType&&<div className="modalBackdrop" onMouseDown={e=>{if(e.currentTarget===e.target)setViewType(null)}}><div className="modal card deliveryRecordsModal" role="dialog" aria-modal="true" aria-labelledby="recTitle">
        <div className="modalHead"><div><h2 id="recTitle">Delivery Records</h2><div className="sub">{periodLabel(recFrom,recTo)} · {recRows.length} {recRows.length===1?'record':'records'}</div></div><button type="button" aria-label="Close" onClick={()=>setViewType(null)}>✕</button></div>
        <div className="recordsToolbar"><div className="segmented" role="tablist" aria-label="Delivery type"><button role="tab" aria-selected={viewType==='local'} className={viewType==='local'?'on':''} onClick={()=>setViewType('local')}>Local</button><button role="tab" aria-selected={viewType==='outstation'} className={viewType==='outstation'?'on':''} onClick={()=>setViewType('outstation')}>Wholesale</button></div>
          <PeriodPicker dates={deliveries.map(d=>d.order_date)} from={recFrom} to={recTo} onChange={(a,b)=>{setRecFrom(a);setRecTo(b)}} allowAll label="Period"/>
          <div className="recordsActions"><button className="btn" onClick={()=>printDeliveryReport(`${viewType==='local'?'Local Retail Delivery':'Wholesale Boxes'} · ${periodLabel(recFrom,recTo)}`,recRows)} disabled={!recRows.length}>Print / PDF</button><button className="btn" onClick={()=>exportExcel(deliveryRows(recRows),`monet-garden-${viewType}-delivery-${(recFrom||'all')}-${(recTo||'dates')}.xlsx`,viewType==='local'?'Local Retail':'Wholesale Boxes')} disabled={!recRows.length}>Export Excel</button></div></div>
        <div className="recordsSummary">{viewType==='local'?<><div><span>Orders</span><b>{recRows.length}</b></div><div><span>Delivery Fees</span><b>{money(recRows.reduce((n,o)=>n+Number(o.delivery_fee||0),0))}</b></div><div><span>Driver Commission</span><b>{money(recRows.reduce((n,o)=>n+Number(o.commission||0),0))}</b></div></>:<><div><span>Records</span><b>{recRows.length}</b></div><div><span>Boxes</span><b>{recRows.reduce((n,o)=>n+Number(o.delivery_quantity||0),0)}</b></div><div><span>Sales</span><b>{money(recRows.reduce((n,o)=>n+Number(o.sales_amount||0),0))}</b></div></>}</div>
        <div className="tableWrap"><table className="table"><thead><tr><th>Date</th><th>Customer</th><th>Phone</th><th>Driver</th><th>{viewType==='local'?'Location':'Area'}</th><th>Items</th>{viewType==='outstation'&&<th>Route</th>}{viewType==='outstation'&&<th>Boxes</th>}<th>Delivery Fee</th>{viewType==='outstation'&&<th>Sales</th>}<th>Status</th><th aria-label="Actions"></th></tr></thead><tbody>{recRows.map(o=><tr key={o.id}><td>{o.order_date}</td><td>{o.customer?.customer_name||'—'}</td><td>{o.customer?.phone||'—'}</td><td>{o.driver?.driver_name||'—'}</td><td>{o.location}</td><td>{o.items||'—'}</td>{viewType==='outstation'&&<td>{o.sales_area==='local'?'Local':'Outstation'}</td>}{viewType==='outstation'&&<td>{o.delivery_quantity}</td>}<td>{money(o.delivery_fee)}</td>{viewType==='outstation'&&<td>{money(o.sales_amount)}</td>}<td><span className={`deliveryStatus is-${o.status}`}>{statusLabel(o.status)}</span></td>{editCell(o)}</tr>)}{!recRows.length&&<tr><td colSpan={12}><div className="emptyState">No {viewType} delivery records for {periodLabel(recFrom,recTo)}.</div></td></tr>}</tbody></table></div>
      </div></div>}

      {showDelivery&&<div className="modalBackdrop" onMouseDown={e=>{if(e.currentTarget===e.target)closeDelivery()}}><form ref={formRef} className="modal card deliveryFormModal" onSubmit={saveDelivery} onInvalidCapture={()=>setMarkEmpty(true)}><div className="modalHead"><div><h2>{editingId?'Edit Delivery':deliveryType==='local'?'New Local Delivery':'New Outstation Delivery (Wholesale)'}</h2><div className="sub">Only the information you need for delivery records.</div></div><button type="button" aria-label="Close" onClick={closeDelivery}>✕</button></div><div className="form neatForm">
        {!editingId&&deliveryType==='local'&&<div className="field full pasteFill"><div className="pasteFillHead"><strong className="pasteTitle">Paste Delivery Form</strong><button type="button" className="btn" onClick={copyDeliveryForm}>Copy Delivery Form</button></div><textarea value={pasteText} onChange={e=>setPasteText(e.target.value)} placeholder={"Paste what the customer sent back, e.g.\n收花人姓名 Collector's Name：Mary\n收花人电话 Collector's Phone Number：016-888 1234\n日期 Date：24/12\n时间 Time：2-4pm\n地址 Location / Address：..."}/><div className="pasteFillActions"><button type="button" className="primary" onClick={fillFromPaste} disabled={!pasteText.trim()}>Fill In Delivery</button>{pasteText&&<button type="button" className="btn" onClick={()=>{setPasteText('');setPasteNote('')}}>Clear</button>}</div>{pasteNote&&<div className="pasteNote" role="status">{pasteNote}</div>}</div>}
        <div className={"field"+need(!form.order_date)}><label>Date</label><input type="date" value={form.order_date} onChange={e=>setField('order_date',e.target.value)} required/></div>
        <div className={"field"+need(!form.driver_id)}><label>Driver Name</label><select value={form.driver_id} onChange={e=>setField('driver_id',e.target.value)} required><option value="">Select driver</option>{editing?.driver_id&&!drivers.some(d=>d.id===editing.driver_id)&&<option value={editing.driver_id}>{editing.driver?.driver_name||'Unknown driver'} (inactive)</option>}{drivers.map(d=><option key={d.id} value={d.id}>{d.driver_name}</option>)}</select></div>
        <div className={"field full"+need(!form.customer_id)}><label>Customer Name & Phone</label><div className="inlineFields"><select value={form.customer_id} onChange={e=>applyCustomer(e.target.value)} required><option value="">Select customer</option>{editing&&!customers.some(c=>c.id===editing.customer_id)&&<option value={editing.customer_id}>{editing.customer?.customer_name||'Unknown customer'} (inactive)</option>}{customers.map(c=><option key={c.id} value={c.id}>{c.customer_name} {c.phone?`· ${c.phone}`:''}</option>)}</select><button type="button" className="btn" onClick={()=>setShowCustomer(true)}>+ Customer</button></div></div>
        {deliveryType==='local'&&<div className="field full"><label>Delivery Kind</label><div className="segmented kindSeg" role="radiogroup" aria-label="Delivery kind"><button type="button" role="radio" aria-checked={!form.is_wholesale} className={!form.is_wholesale?'on':''} onClick={()=>{setField('is_wholesale',false);setField('delivery_quantity','1');if(form.items==='Wholesale Boxes')setField('items','Bouquet')}}>Retail Order</button><button type="button" role="radio" aria-checked={!!form.is_wholesale} className={form.is_wholesale?'on':''} onClick={()=>{setField('is_wholesale',true);setField('items','Wholesale Boxes')}}>Wholesale Boxes</button></div><div className="sub">{form.is_wholesale?'Counts as wholesale sales. Driver commission follows the delivery fee unless you type another amount.':'A flower order delivered in Kuching. Counted as an order, not as sales.'}</div></div>}
        {deliveryType==='local'?<div className={"field full"+need(!finalLocation())}><label>Location</label><select value={form.location} onChange={e=>setField('location',e.target.value)} required><option value="">Select location</option>{LOCAL_LOCATIONS.map(x=><option key={x} value={x}>{x}</option>)}<option value="Others">Others</option></select>{form.location==='Others'&&<input value={form.other_location} onChange={e=>setField('other_location',e.target.value)} placeholder="Type location" required/>}</div>:<div className="field full"><label>Area</label><select value={form.location} onChange={e=>setField('location',e.target.value)} required><option value="">Select area</option>{OUTSTATION_AREAS.map(x=><option key={x} value={x}>{x}</option>)}<option value="Others">Others</option></select>{form.location==='Others'&&<input value={form.other_location} onChange={e=>setField('other_location',e.target.value)} placeholder="Type area" required/>}</div>}
        {deliveryType==='local'&&!form.is_wholesale&&<>
        <div className="field full"><label>Delivery Address</label><textarea value={dx.address} onChange={e=>setDx(x=>({...x,address:e.target.value}))} placeholder="House / unit, street, taman, or a Google Maps link (leave empty if the customer has not sent it yet)"/><LinksIn text={dx.address}/></div>
        <div className="field"><label>Time From</label><input type="time" value={(dx.time_from||'').slice(0,5)} onChange={e=>setDx(x=>({...x,time_from:e.target.value}))}/></div>
        <div className="field"><label>Time To</label><input type="time" value={(dx.time_to||'').slice(0,5)} onChange={e=>setDx(x=>({...x,time_to:e.target.value}))}/></div>
        <div className="field full"><label className="pendingCheck sameCheck"><input type="checkbox" checked={dx.same} onChange={e=>setDx(x=>({...x,same:e.target.checked}))}/><span>Recipient is the same as customer</span></label></div>
        {!dx.same&&<><div className="field"><label>Recipient Name</label><input value={dx.recipient_name} onChange={e=>setDx(x=>({...x,recipient_name:e.target.value}))} placeholder="Who receives the flowers"/></div><div className="field"><label>Recipient Phone</label><PhoneInput value={dx.recipient_phone} onChange={v=>setDx(x=>({...x,recipient_phone:v}))} none={dx.recipient_no_phone} onNone={v=>setDx(x=>({...x,recipient_no_phone:v}))} placeholder="12-345 6789"/></div></>}
        </>}
        <div className="field full"><label>Items</label><select value={form.items} onChange={e=>setField('items',e.target.value)} required>{ITEM_OPTIONS.filter(x=>x!=='Wholesale Boxes'||deliveryType==='outstation'||form.is_wholesale||form.items===x).map(x=><option key={x} value={x}>{x}</option>)}<option value="Others">Others</option></select>{form.items==='Others'&&<input value={form.other_items} onChange={e=>setField('other_items',e.target.value)} placeholder="Type item" required/>}</div>
        {(deliveryType==='outstation'||form.is_wholesale)&&<div className="field"><label>Number of Boxes</label><input type="number" min="1" step="1" value={form.delivery_quantity} onChange={e=>setField('delivery_quantity',e.target.value)} required/>{deliveryType==='outstation'&&<div className="sub">Delivery fee: RM{outstationFeeFor(Math.max(1,Number(form.delivery_quantity)||1)).toFixed(2)}</div>}</div>}
        {deliveryType==='local'&&<div className="field"><label>Delivery Fee (RM)</label><input type="number" min="0" step="0.01" value={form.delivery_fee} onChange={e=>setField('delivery_fee',e.target.value)} required/></div>}
        <div className="field"><label>{(deliveryType==='outstation'||form.is_wholesale)?'Wholesale Sales (RM)':'Order Amount (RM)'}</label><input type="number" min="0" step="0.01" value={form.sales_amount} onChange={e=>setField('sales_amount',e.target.value)} required/></div>
        {deliveryType==='local'&&<div className="field"><label>Driver Commission (RM)</label><input type="number" min="0" step="0.01" value={commissionShown} onChange={e=>setField('commission',e.target.value)} required/><div className="sub">Default RM{standardCommission().toFixed(2)}.{Number(commissionShown)!==standardCommission()||commissionShown===''?<> <button type="button" className="btn" onClick={()=>setField('commission',String(standardCommission()))}>Use default</button></>:' Type another amount to change it.'}</div></div>}
        <div className={`field ${deliveryType==="outstation"||form.is_wholesale?"statusField":""}`}><label>Status</label><select value={form.status} onChange={e=>setField('status',e.target.value)}><option value="scheduled">Scheduled (Not Yet Delivered)</option><option value="delivered">Delivered</option><option value="cancelled">Cancelled</option></select></div>
      </div>{message&&<div className="notice" role="alert">{message}</div>}<div className="modalActions"><button type="button" className="btn" onClick={closeDelivery}>Cancel</button>{editingId&&<button type="button" className="danger" onClick={deleteDelivery} disabled={saving}>Delete</button>}<button className="primary" disabled={saving}>{saving?'Saving...':'Save Delivery'}</button></div></form></div>}

      {false&&showDriver&&<div className="modalBackdrop" onMouseDown={e=>{if(e.currentTarget===e.target){setShowDriver(false);setDriverEditingId(null)}}}><div className="modal card" style={{width:'min(760px,100%)'}}><div className="modalHead"><div><h2>Drivers Register</h2><div className="sub">Add, edit or delete active drivers.</div></div><button type="button" onClick={()=>{setShowDriver(false);setDriverEditingId(null)}}>✕</button></div><form onSubmit={saveDriver}><div className="form"><div className="field"><label>Driver Name</label><input value={driverForm.driver_name} onChange={e=>setDriverForm({...driverForm,driver_name:e.target.value})} required/></div><div className="field"><label>Phone</label><input value={driverForm.phone} onChange={e=>setDriverForm({...driverForm,phone:e.target.value})}/></div></div><div className="modalActions"><button type="button" className="btn" onClick={()=>{setDriverEditingId(null);setDriverForm({driver_name:'',phone:''})}}>Clear</button><button className="primary" disabled={saving}>{saving?(driverEditingId?'Saving...':'Registering...'):(driverEditingId?'Save Changes':'Register Driver')}</button></div></form></div></div>}



      {showCustomer&&<div className="modalBackdrop" onMouseDown={e=>{if(e.currentTarget===e.target)setShowCustomer(false)}}><form className="modal card smallModal" onSubmit={saveCustomer}><div className="modalHead"><h2>New Delivery Customer</h2><button type="button" onClick={()=>setShowCustomer(false)}>✕</button></div><div className="form"><div className="field full"><label>Customer Name</label><input value={customerForm.customer_name} onChange={e=>setCustomerForm({...customerForm,customer_name:e.target.value})} required/></div><div className="field full"><label>Phone</label><input value={customerForm.phone} onChange={e=>setCustomerForm({...customerForm,phone:e.target.value})}/></div><div className="field full"><label>Type</label><select value={customerForm.sales_area} onChange={e=>setCustomerForm({...customerForm,sales_area:e.target.value as any})}><option value="local">Local</option><option value="outstation">Outstation</option></select></div></div><div className="modalActions"><button type="button" className="btn" onClick={()=>setShowCustomer(false)}>Cancel</button><button className="primary" disabled={saving}>{saving?'Saving...':'Save Customer'}</button></div></form></div>}

      {customerView&&<div className="modalBackdrop" onMouseDown={e=>{if(e.currentTarget===e.target)setCustomerView(null)}}><div className="modal card reportModal"><div className="modalHead"><div><h2>{customerView.name}</h2><div className="sub">{customerView.phone||'No phone'} · {plural(customerView.orders,'order','orders')} · {money(customerView.sales)}</div></div><button onClick={()=>setCustomerView(null)}>✕</button></div><div className="miniActions reportActions"><button className="btn" onClick={()=>printTable(`Customer Sales - ${customerView.name}`,deliveryRows(customerDeliveries),['Date','Customer','Phone','Driver','Area','Items','Boxes','Delivery Fee','Sales Amount','Status'])}>Print</button><button className="btn" onClick={()=>exportExcel(deliveryRows(customerDeliveries),`customer-${customerView.name.replace(/[^a-z0-9]+/gi,'-')}.xlsx`,'Customer Sales')}>Export Excel</button></div><div className="tableWrap"><table className="table"><thead><tr><th>Date</th><th>Type</th><th>Area</th><th>Items</th><th>Sales</th></tr></thead><tbody>{customerDeliveries.map(o=><tr key={o.id}><td>{o.order_date}</td><td>{o.sales_area}</td><td>{o.location}</td><td>{o.items}</td><td>{money(o.sales_amount)}</td></tr>)}</tbody></table></div></div></div>}

    {dialog}</div></Shell>
}