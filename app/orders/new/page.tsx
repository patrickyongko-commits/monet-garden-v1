'use client'
import {COMPANY} from '@/lib/letterhead'
import Image from 'next/image'
import Link from 'next/link'
import { Suspense, useEffect, useRef, useState, useId, isValidElement, cloneElement } from 'react'
import {useRouter,useSearchParams} from 'next/navigation'
import {supabase} from '@/lib/supabase'
import Shell from '@/components/Shell'
import BannerMedia from '@/components/BannerMedia'
import {LOCAL_LOCATIONS,deliveryItemFor,phoneKey} from '@/lib/delivery'
const db=supabase
const types=['Bouquet','Bridal Bouquet','Corsage','Basket','Stand','Table Arrangement','Vase','Wedding Deco','Centerpiece','Workshop','Others']
const occasions=['Anniversary','Birthday','Congratulations','Condolences',"Father’s Day",'Get Well Soon','Graduation','House Warming',"Mother’s Day",'Others',"Valentine’s Day",'Wedding']
const fulfilments=[['self_pick','Self Pick'],['delivery','Delivery']]
const onlineSources=['WhatsApp','Instagram','Personal']
const CASH_SALE='CASH SALE'
const statuses=[['confirmed','Confirmed'],['delivered_collected','Delivered / Collected'],['cancelled','Cancelled']]
function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function Page(){
 const r=useRouter(),params=useSearchParams(),fileRef=useRef<HTMLInputElement|null>(null)
 const duplicateId=params.get('duplicate'),editId=params.get('edit')
 const [florists,setFlorists]=useState<any[]>([]),[commissionRates,setCommissionRates]=useState<any[]>([]),[saving,setSaving]=useState(false),[msg,setMsg]=useState(''),[photoPreview,setPhotoPreview]=useState<string|null>(null),[photoFile,setPhotoFile]=useState<File|null>(null)
 const [showDeliveryModal,setShowDeliveryModal]=useState(false),[drivers,setDrivers]=useState<any[]>([]),[localFee,setLocalFee]=useState(15),[localCommission,setLocalCommission]=useState(15),[origFulfilment,setOrigFulfilment]=useState('')
 const [addressPending,setAddressPending]=useState(false),msgRef=useRef<HTMLDivElement|null>(null)
 const [dl,setDl]=useState<any>({location:'',other_location:'',fee:'',driver_id:''})
 const [f,setF]=useState<any>({order_date:today(),collection_date:today(),time_from:'',time_to:'',florist_name:'',customer_name:'',customer_phone:'',customer_source:'WhatsApp',occasion:'',order_type:'Bouquet',other_item_type:'',quantity:1,unit_price:'',amount:'',payment_status:'unpaid',status:'confirmed',fulfilment:'self_pick',address:'',wishing_card:false,wishing_message:'',reference_image_url:'',remarks:''})
 useEffect(()=>{db.from('florists').select('*').eq('active',true).order('name').then(({data})=>setFlorists(data||[]));db.from('florist_commission_rates').select('*').then(({data})=>setCommissionRates(data||[]));db.from('drivers').select('*').eq('is_active',true).order('driver_name').then(({data})=>setDrivers(data||[]));db.from('delivery_settings').select('*').eq('id',1).maybeSingle().then(({data})=>{if(data){setLocalFee(Number(data.local_fee_per_address)||15);setLocalCommission(Number(data.local_commission_per_trip??15)||0)}});if(editId)loadOrder(editId);else if(duplicateId)loadOrder(duplicateId,true)},[editId,duplicateId])
 async function loadOrder(id:string,duplicate=false){const {data,error}=await db.from('orders').select('*').eq('id',id).single();if(error){setMsg(error.message);return};if(!duplicate)setOrigFulfilment(data.fulfilment||'');const qty=Number(data.quantity||1),unit=data.unit_price!==null&&data.unit_price!==undefined?data.unit_price:(Number(data.amount||0)/Math.max(qty,1));setF({order_date:duplicate?today():data.order_date||today(),collection_date:duplicate?today():data.collection_date||today(),time_from:duplicate?'':data.time_from||'',time_to:duplicate?'':data.time_to||'',florist_name:data.florist_name||'',customer_name:data.customer_name||'',customer_phone:data.customer_phone||'',customer_source:duplicate?(data.customer_source||'WhatsApp'):(data.customer_source||''),occasion:data.occasion||'',order_type:data.order_type||'Bouquet',other_item_type:data.other_item_type||'',quantity:qty,unit_price:duplicate?'':unit,amount:duplicate?'':(data.amount??''),payment_status:duplicate?'unpaid':(data.payment_status||'unpaid'),status:duplicate?'confirmed':(data.status||'confirmed'),fulfilment:data.fulfilment||'self_pick',address:data.address||'',wishing_card:!!data.wishing_card,wishing_message:data.wishing_message||'',reference_image_url:data.reference_image_url||'',remarks:data.remarks||''});setAddressPending((data.fulfilment==='delivery')&&!String(data.address||'').trim());setPhotoPreview(data.reference_image_url||null);if(duplicate)setMsg('Order details copied. Please select the new order and collection schedule.')}
 function update(k:string,v:any){setF((x:any)=>({...x,[k]:v}))}
 async function compressImage(file:File){
  if(!file.type.startsWith('image/')) return file
  const originalSize=file.size
  const maxSize=2000, targetMin=500*1024, targetMax=850*1024
  const bitmap=await createImageBitmap(file)
  const scale=Math.min(1,maxSize/Math.max(bitmap.width,bitmap.height))
  const width=Math.max(1,Math.round(bitmap.width*scale)),height=Math.max(1,Math.round(bitmap.height*scale))
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d');if(!ctx){bitmap.close();return file}
  ctx.drawImage(bitmap,0,0,width,height);bitmap.close()
  const encode=async(q:number)=>await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',q))
  let quality=0.85,blob=await encode(quality)
  if(!blob)return file
  if(originalSize>targetMin && blob.size<targetMin){
    blob=await encode(0.95)
  }
  if(blob && blob.size>targetMax){
    let lo=0.55,hi=quality,best:Blob|null=null
    for(let i=0;i<7;i++){const q=(lo+hi)/2;const b=await encode(q);if(!b)break;if(b.size>targetMax){hi=q}else{best=b;lo=q}}
    if(best)blob=best
  }
  if(!blob)return file
  // Never inflate a small original just to hit a size target.
  if(originalSize<targetMin && blob.size>originalSize) return file
  const base=(file.name.replace(/\.[^.]+$/,'')||'reference-image').replace(/[^a-z0-9_-]+/gi,'_')
  return new File([blob],`${base}.jpg`,{type:'image/jpeg',lastModified:Date.now()})
}
 async function preparePhoto(file:File){
  try{const compressed=await compressImage(file);setPhotoFile(compressed);setPhotoPreview(URL.createObjectURL(compressed));setMsg(`Image prepared: ${(compressed.size/1024).toFixed(0)} KB. It will be uploaded automatically when you save.`)}
  catch{setPhotoFile(file);setPhotoPreview(URL.createObjectURL(file));setMsg('Image preview ready. Compression will be attempted when saving.')}
 }
 async function choosePhoto(e:React.ChangeEvent<HTMLInputElement>){const file=e.target.files?.[0];if(!file)return;await preparePhoto(file)}
 function pastePhoto(e:React.ClipboardEvent<HTMLDivElement>){const items=Array.from(e.clipboardData.items);const item=items.find(x=>x.type.startsWith('image/'));if(!item)return;const file=item.getAsFile();if(!file)return;e.preventDefault();const ext=(file.type.split('/')[1]||'png').replace('jpeg','jpg');const named=new File([file],`pasted-reference-${Date.now()}.${ext}`,{type:file.type});void preparePhoto(named)}
 async function uploadPhoto(){if(!photoFile)return f.reference_image_url||'';const file=await compressImage(photoFile);setPhotoFile(file);const path=`orders/${crypto.randomUUID()}.jpg`;const {error}=await db.storage.from('order-references').upload(path,file,{contentType:'image/jpeg',upsert:false});if(error)throw new Error(`Reference image upload failed: ${error.message}. Please run the storage setup SQL included with this package.`);const {data}=db.storage.from('order-references').getPublicUrl(path);if(!data?.publicUrl)throw new Error('Reference image URL could not be created.');return data.publicUrl}
 function showMsg(m:string){setMsg(m);if(m)requestAnimationFrame(()=>msgRef.current?.scrollIntoView({behavior:'smooth',block:'center'}))}
 async function save(){setMsg('');setSaving(true);try{const m=await saveInner();if(m)showMsg(m)}catch(e:any){showMsg(e?.message||'Could not save the order. Please check your connection and try again.')}finally{setSaving(false)}}
 async function saveInner():Promise<string>{const {data:{user}}=await db.auth.getUser();if(!user){return 'Please sign in.'}if(!f.order_date){return 'Order Date is required.'}if(!f.collection_date){return 'Collection Date is required.'}if(!f.florist_name){return 'Please select a Florist.'}if(!f.customer_name.trim()){return 'Customer Name is required. For walk-in customers you can keep CASH SALE.'}if(f.customer_source!=='Walk In'&&!f.customer_phone.trim()){return 'Phone Number is required for online orders.'}if(!f.customer_source){return 'Choose how the customer reached us: Online or Walk In.'}if(!f.order_type){return 'Please select an Item Type.'}if(f.order_type==='Others'&&!f.other_item_type.trim()){return 'Please enter the Other Item Type.'}if(Number(f.quantity)<1){return 'Quantity must be at least 1.'}if(Number(f.unit_price)<0){return 'Unit Price cannot be negative.'}if(f.time_from&&f.time_to&&f.time_from>f.time_to){return 'Time From must be before Time To.'}if(f.fulfilment==='delivery'&&!addressPending&&!f.address.trim()){setShowDeliveryModal(true);return 'Please enter the Delivery Address, or tick Address pending.'}if(f.fulfilment==='delivery'&&origFulfilment!=='delivery'&&!(dl.location==='Others'?dl.other_location.trim():dl.location)){setShowDeliveryModal(true);return 'Please choose the delivery area.'}const {data:latestRates,error:ratesError}=await db.from('florist_commission_rates').select('order_type,commission_rate,updated_at');const effectiveRates=latestRates||commissionRates;if(ratesError&&!effectiveRates.length){return 'Unable to load florist commission rates. Please try again.'}setCommissionRates(effectiveRates);let imageUrl='';try{imageUrl=await uploadPhoto()}catch(e:any){return e?.message||'Unable to save the reference image.'}const qty=Math.max(1,Number(f.quantity||1)),unit=Math.max(0,Number(f.unit_price||0)),total=qty*unit;const commissionRate=Number(effectiveRates.find((x:any)=>x.order_type===f.order_type)?.commission_rate??0),commissionAmount=f.status==='cancelled'?0:Number((total*commissionRate/100).toFixed(2));const payload={florist_commission_rate:commissionRate,florist_commission_amount:commissionAmount,order_date:f.order_date,collection_date:f.collection_date,time_from:f.time_from||null,time_to:f.time_to||null,florist_name:f.florist_name,customer_name:f.customer_name.trim(),customer_phone:f.customer_phone.trim(),customer_source:f.customer_source||null,occasion:f.occasion||null,order_type:f.order_type,other_item_type:f.order_type==='Others'?(f.other_item_type||null):null,quantity:qty,unit_price:unit,amount:total,payment_status:f.payment_status==='paid'?'paid':'unpaid',status:f.status||'confirmed',fulfilment:f.fulfilment,address:f.fulfilment==='delivery'?(f.address.trim()||null):null,wishing_card:!!f.wishing_card,wishing_message:f.wishing_card?(f.wishing_message||null):null,reference_image_url:imageUrl||null,remarks:f.remarks||null};const result=editId?await db.from('orders').update(payload).eq('id',editId):await db.from('orders').insert({...payload,created_by:user.id,deleted_at:null});if(result.error){return /payment_status/.test(result.error.message)?'The Paid / Unpaid column is not in the database yet. Please run the SQL update first, then save again.':result.error.message}if(f.fulfilment==='delivery'&&f.status!=='cancelled'){const note=await addLocalDelivery();if(note)return note}r.push('/orders');return ''}
 // Save this order to Local Delivery too: same customer (matched by phone, or registered), collection date as the delivery date.
 // Skips if that customer already has a local delivery on that date, so re-saving an order never creates a duplicate.
 async function addLocalDelivery():Promise<string>{
  const fail=(m:string)=>`Order saved, but it could not be added to Local Delivery (${m}). Please add it on the Delivery page.`
  const location=dl.location==='Others'?dl.other_location.trim():dl.location
  if(!location)return fail('no delivery area chosen')
  const {data:customers,error:cErr}=await db.from('wholesale_customers').select('id,customer_name,phone,is_active')
  if(cErr)return fail(cErr.message)
  let customer:any=(customers||[]).find((c:any)=>phoneKey(c.phone)&&phoneKey(c.phone)===phoneKey(f.customer_phone))
  if(!customer){const {data,error}=await db.from('wholesale_customers').insert({customer_name:f.customer_name.trim(),phone:f.customer_phone.trim()||null,sales_area:'local'}).select('*').single();if(error)return fail(error.message);customer=data}
  const {data:existing}=await db.from('wholesale_orders').select('id').eq('customer_id',customer.id).eq('order_date',f.collection_date).eq('sales_area','local').is('deleted_at',null).limit(1)
  if(existing&&existing.length)return ''
  const {error}=await db.from('wholesale_orders').insert({order_date:f.collection_date,customer_id:customer.id,driver_id:dl.driver_id||null,location,sales_area:'local',delivery_type:'local',delivery_quantity:1,delivery_fee:Math.max(0,Number(dl.fee===''?localFee:dl.fee)||0),items:deliveryItemFor(f.order_type,f.other_item_type),sales_amount:0,commission:localCommission,status:'scheduled'})
  return error?fail(error.message):''
 }
 function chooseChannel(ch:'online'|'walk_in'){setF((x:any)=>ch==='walk_in'?{...x,customer_source:'Walk In',customer_name:x.customer_name.trim()?x.customer_name:CASH_SALE}:{...x,customer_source:onlineSources.includes(x.customer_source)?x.customer_source:'WhatsApp',customer_name:x.customer_name===CASH_SALE?'':x.customer_name})}
 function chooseFulfilment(v:string){update('fulfilment',v);if(v==='delivery'&&origFulfilment!=='delivery')setShowDeliveryModal(true)}
 function closeDeliveryModal(keep:boolean){setShowDeliveryModal(false);if(!keep&&!f.address.trim()&&!addressPending&&!dl.location)update('fulfilment','self_pick')}
 async function softDelete(){if(!editId){setMsg('Save the order first before deleting it.');return}if(!window.confirm('Move this order to Deleted History?'))return;const {error}=await db.from('orders').update({deleted_at:new Date().toISOString()}).eq('id',editId);if(error)setMsg(error.message);else r.push('/orders/deleted')}
 function duplicate(){if(editId)r.push(`/orders/new?duplicate=${editId}`);else setMsg('Save the order first before duplicating it.')}
 function printTicket(){window.print()}
 return <Shell active="Orders"><div className="top pageBanner"><BannerMedia focus="center 45%" page="new-order"/><div><div className="title">{editId?'Edit Order':'New Order'}</div><div className="sub">{editId?'Update the details, then save.':'Customer, item and collection details for a new flower order.'}</div></div><div className="bannerActions"><Link className="btn bannerAside" href="/orders">← Orders</Link></div></div><div className="card"><div className="form neatForm orderFlow">
 <div className="field full orderChannel"><label>Customer Came From</label>
  <div className="orderChannelRow"><div className="segmented orderChannelMain" role="radiogroup" aria-label="Customer came from"><button type="button" role="radio" aria-checked={f.customer_source!=='Walk In'&&!!f.customer_source} className={f.customer_source&&f.customer_source!=='Walk In'?'on':''} onClick={()=>chooseChannel('online')}>Online</button><button type="button" role="radio" aria-checked={f.customer_source==='Walk In'} className={f.customer_source==='Walk In'?'on':''} onClick={()=>chooseChannel('walk_in')}>Walk In</button></div>
  {f.customer_source&&f.customer_source!=='Walk In'&&<div className="orderChannelSources" role="radiogroup" aria-label="Online source">{onlineSources.map(src=><button type="button" key={src} role="radio" aria-checked={f.customer_source===src} className={`sourceChip ${f.customer_source===src?'on':''}`} onClick={()=>update('customer_source',src)}>{src}</button>)}</div>}
  {f.customer_source==='Walk In'&&<span className="orderChannelHint">Name defaults to CASH SALE. Type the customer's name if they give it. Phone is optional.</span>}</div></div>
 <Field label="Customer Name"><input required value={f.customer_name} onChange={e=>update('customer_name',e.target.value)} onFocus={e=>{if(f.customer_name===CASH_SALE)e.currentTarget.select()}} placeholder="Enter customer name"/></Field>
 <Field label={f.customer_source==='Walk In'?'Customer Phone No. (Optional)':'Customer Phone No.'}><input required={f.customer_source!=='Walk In'} value={f.customer_phone} onChange={e=>update('customer_phone',e.target.value)} placeholder={f.customer_source==='Walk In'?'Optional for walk-in':'Enter phone number'}/></Field>
 <Field label="Order Date"><input required type="date" value={f.order_date} onChange={e=>update('order_date',e.target.value)}/></Field>
 <Field label="Collection Date"><input required type="date" value={f.collection_date} onChange={e=>update('collection_date',e.target.value)}/></Field>
 <Field label="Time From"><TimeSelect label="Time from" value={f.time_from} onChange={(v)=>update('time_from',v)} /></Field>
 <Field label="Time To"><TimeSelect label="Time to" value={f.time_to} onChange={(v)=>update('time_to',v)} /></Field>
 <Field label="Florist"><select value={f.florist_name} onChange={e=>update('florist_name',e.target.value)}><option value="">Select florist</option>{florists.map(x=><option key={x.id}>{x.name}</option>)}</select></Field>
 <Field label="Occasion"><select value={f.occasion} onChange={e=>update('occasion',e.target.value)}><option value="">Select occasion</option>{occasions.map(x=><option key={x}>{x}</option>)}</select></Field>
 <Field label="Item Type"><select value={f.order_type} onChange={e=>update('order_type',e.target.value)}>{types.map(x=><option key={x}>{x}</option>)}</select></Field>
 {f.order_type==='Others'&&<Field label="Other Item Type"><input value={f.other_item_type} onChange={e=>update('other_item_type',e.target.value)} placeholder="Type item / arrangement type"/></Field>}
 <Field label="Quantity"><input type="number" min="1" step="1" value={f.quantity} onChange={e=>update('quantity',e.target.value)}/></Field>
 <Field label="Unit Price (RM)"><input type="number" min="0" step="0.01" value={f.unit_price} onChange={e=>update('unit_price',e.target.value)} placeholder="0.00"/></Field>
 <Field label="Total Amount (RM)"><input readOnly value={(Math.max(0,Number(f.quantity||0))*Math.max(0,Number(f.unit_price||0))).toFixed(2)}/></Field>
 <div className="field"><label>Payment</label><div className="segmented paySeg" role="radiogroup" aria-label="Payment"><button type="button" role="radio" aria-checked={f.payment_status==='paid'} className={f.payment_status==='paid'?'on isPaid':''} onClick={()=>update('payment_status','paid')}>Paid</button><button type="button" role="radio" aria-checked={f.payment_status!=='paid'} className={f.payment_status!=='paid'?'on isUnpaid':''} onClick={()=>update('payment_status','unpaid')}>Unpaid</button></div></div>

 <Field label="Status"><select className={'statusSelect status-'+f.status} value={f.status} onChange={e=>update('status',e.target.value)}>{statuses.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
 <Field label="Fulfilment"><select value={f.fulfilment} onChange={e=>chooseFulfilment(e.target.value)}>{fulfilments.map(([v,l])=><option key={v} value={v}>{l}</option>)}{f.fulfilment==='walk_in'&&<option value="walk_in">Walk In (old)</option>}</select></Field>
 {f.fulfilment==='delivery'&&<div className="field full"><label>Local Delivery</label><div className="deliveryLinkSummary"><div><strong>{f.address?f.address:addressPending?'Address pending · customer will send later':'No address yet'}</strong><span>{[dl.location==='Others'?dl.other_location:dl.location,origFulfilment==='delivery'?'Already a delivery order':`Fee ${'RM '+Number(dl.fee===''?localFee:dl.fee||0).toFixed(2)}`,drivers.find(d=>d.id===dl.driver_id)?.driver_name].filter(Boolean).join(' · ')}</span></div><button type="button" className="btn" onClick={()=>setShowDeliveryModal(true)}>{f.address?'Edit Delivery':'Add Delivery Details'}</button></div></div>}
 <Field label="Wishing Card"><select value={String(f.wishing_card)} onChange={e=>update('wishing_card',e.target.value==='true')}><option value="false">No</option><option value="true">Yes</option></select></Field>
 {f.wishing_card&&<Field label="Wishing Card Message" full><textarea value={f.wishing_message} onChange={e=>update('wishing_message',e.target.value)}/></Field>}
 <div className="field full"><label>Reference Image</label><div className="referenceBox" tabIndex={0} onPaste={pastePhoto}>{photoPreview?<div className="referenceContent"><img src={photoPreview} alt="Reference"/><div className="referenceActions"><button type="button" onClick={()=>fileRef.current?.click()}>Change Image</button><button type="button" className="danger" onClick={()=>{setPhotoFile(null);setPhotoPreview(null);update('reference_image_url','')}}>Remove</button></div></div>:<button type="button" className="btn" onClick={()=>fileRef.current?.click()}>＋ Add / Upload Reference Image</button>}<input ref={fileRef} type="file" accept="image/*" onChange={choosePhoto} style={{display:'none'}}/><div className="sub">Upload an image or press <b>Ctrl + V</b> here to paste a screenshot/reference image.</div></div></div>
 <Field label="Remarks" full><textarea value={f.remarks} onChange={e=>update('remarks',e.target.value)} placeholder="Add special instructions, notes or remarks for this order"/></Field>
 {msg&&<div className="full msg orderMsg" ref={msgRef} role="alert">{msg}</div>}<div className="full orderActions"><div className="actionLeft">{editId&&<button type="button" className="danger" onClick={softDelete}>Delete</button>}{editId&&<button type="button" onClick={duplicate}>Duplicate</button>}<button type="button" className="btn" onClick={printTicket}>Print Ticket</button></div><div className="actionRight"><Link className="btn" href="/orders">Cancel</Link><button type="button" className="primary" onClick={save} disabled={saving}>{saving?'Saving…':'Save Order'}</button></div></div>
 </div></div><div className="printTicket"><div className="mg-wm" aria-hidden="true"/><header className="ticketLetterhead"><img src="/logo.png" alt=""/><div className="co"><b>{COMPANY.name}</b><span>{COMPANY.tagline}</span>{[COMPANY.registration&&`SSM ${COMPANY.registration}`,COMPANY.address,COMPANY.phone&&`Tel ${COMPANY.phone}`,COMPANY.email,COMPANY.instagram&&`IG ${COMPANY.instagram}`].filter(Boolean).length>0&&<small>{[COMPANY.registration&&`SSM ${COMPANY.registration}`,COMPANY.address,COMPANY.phone&&`Tel ${COMPANY.phone}`,COMPANY.email,COMPANY.instagram&&`IG ${COMPANY.instagram}`].filter(Boolean).join(' · ')}</small>}</div><div className="doc"><b>Order Ticket</b><span>{editId?`Order ${String(editId).slice(0,8).toUpperCase()}`:'New Order'}</span></div></header><div className="ticketGrid"><div><span>Collection Date</span><b>{f.collection_date||'-'}</b></div><div><span>Collection Time</span><b>{f.time_from&&f.time_to?f.time_from+' - '+f.time_to:(f.time_from||f.time_to||'Flexible')}</b></div><div><span>Florist</span><b>{f.florist_name||'-'}</b></div><div><span>Customer</span><b>{f.customer_name||'-'}</b></div><div><span>Phone</span><b>{f.customer_phone||'-'}</b></div><div><span>Customer Source</span><b>{f.customer_source||'Not recorded'}</b></div><div><span>Occasion</span><b>{f.occasion||'-'}</b></div><div><span>Item</span><b>{f.order_type==='Others'&&f.other_item_type?f.other_item_type:f.order_type}</b></div><div><span>Quantity</span><b>{f.quantity||1}</b></div><div><span>Unit Price</span><b>RM {Number(f.unit_price||0).toFixed(2)}</b></div><div><span>Total</span><b>RM {(Math.max(0,Number(f.quantity||0))*Math.max(0,Number(f.unit_price||0))).toFixed(2)}</b></div><div><span>Status</span><b>{statuses.find(x=>x[0]===f.status)?.[1]||f.status}</b></div></div>{f.fulfilment==='delivery'&&<div className="ticketBlock"><span>Delivery Address</span><b>{f.address||'-'}</b></div>}<div className="ticketBlock"><span>Wishing Card</span><b>{f.wishing_card?'Yes':'No'}{f.wishing_card&&f.wishing_message?` — ${f.wishing_message}`:''}</b></div><div className="ticketBlock"><span>Remarks</span><b>{f.remarks||'-'}</b></div><footer className="ticketFooter"><span>{COMPANY.name} · Kuching, Sarawak</span><span>Thank you for choosing Monet Garden</span></footer></div>{showDeliveryModal&&<div className="modalBackdrop" onMouseDown={e=>{if(e.currentTarget===e.target)closeDeliveryModal(true)}}><div className="modal card deliveryLinkModal" role="dialog" aria-modal="true" aria-labelledby="dlTitle"><div className="modalHead"><div><h2 id="dlTitle">Local Delivery</h2><div className="sub">{origFulfilment==='delivery'?'This order is already a delivery. Changes to area, fee or driver are made on the Delivery page.':'Add the address and fee. When you save the order, it is also added to Local Delivery.'}</div></div><button type="button" aria-label="Close" onClick={()=>closeDeliveryModal(true)}>✕</button></div>
 <div className="deliveryLinkFacts"><div><span>Customer</span><b>{f.customer_name||'—'}</b></div><div><span>Phone</span><b>{f.customer_phone||'—'}</b></div><div><span>Item</span><b>{(f.order_type==='Others'?f.other_item_type||'Others':f.order_type)} × {f.quantity||1}</b></div><div><span>Delivery Date</span><b>{f.collection_date?new Date(f.collection_date+'T00:00').toLocaleDateString('en-MY',{weekday:'short',day:'numeric',month:'short',year:'numeric'}):'—'}{f.time_from?` · ${f.time_from.slice(0,5)}${f.time_to?'–'+f.time_to.slice(0,5):''}`:''}</b></div></div>
 <div className="form neatForm">
 <div className="field full"><label>Delivery Address</label><textarea autoFocus value={f.address} onChange={e=>{update('address',e.target.value);if(e.target.value.trim())setAddressPending(false)}} placeholder={addressPending?'Leave empty until the customer sends it':'House / unit, street, taman'}/><label className="pendingCheck"><input type="checkbox" checked={addressPending} onChange={e=>setAddressPending(e.target.checked)}/><span>Address pending (customer will send it later)</span></label></div>
 {origFulfilment!=='delivery'&&<><div className="field"><label>Area</label><select value={dl.location} onChange={e=>setDl((x:any)=>({...x,location:e.target.value}))}><option value="">Select area</option>{LOCAL_LOCATIONS.map(x=><option key={x} value={x}>{x}</option>)}<option value="Others">Others</option></select>{dl.location==='Others'&&<input value={dl.other_location} onChange={e=>setDl((x:any)=>({...x,other_location:e.target.value}))} placeholder="Type area"/>}</div>
 <div className="field"><label>Delivery Fee (RM)</label><input type="number" min="0" step="0.01" value={dl.fee===''?String(localFee):dl.fee} onChange={e=>setDl((x:any)=>({...x,fee:e.target.value}))}/></div>
 <div className="field full"><label>Driver</label><select value={dl.driver_id} onChange={e=>setDl((x:any)=>({...x,driver_id:e.target.value}))}><option value="">Assign Later</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.driver_name}</option>)}</select></div></>}
 </div>
 <div className="modalActions"><button type="button" className="btn" onClick={()=>closeDeliveryModal(false)}>Cancel</button><button type="button" className="primary" onClick={()=>closeDeliveryModal(true)}>Done</button></div></div></div>}</Shell>
}
export default function NewOrder(){return <Suspense fallback={<div className="main"><div className="card">Loading…</div></div>}><Page/></Suspense>}

function TimeSelect({value,onChange,label}:{value:string,onChange:(value:string)=>void,label:string}){
 const options:string[]=[]
 for(let h=6;h<=21;h++) for(const m of [0,30]){
  if(h===21&&m===30) continue
  options.push(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`)
 }
 const current=(value||'').slice(0,5)
 // Keep an older saved time that isn't on the 30-minute list (e.g. 14:15) selectable.
 if(current&&!options.includes(current))options.push(current),options.sort()
 const fmt=(t:string)=>{const [h,m]=t.split(':').map(Number);return `${h%12||12}:${String(m).padStart(2,'0')} ${h<12?'AM':'PM'}`}
 return <select className="timeSelect" aria-label={label} value={current} onChange={e=>onChange(e.target.value)}>
  <option value="">Flexible / not set</option>
  {options.map(t=><option key={t} value={t}>{fmt(t)}</option>)}
 </select>
}

function Field({label,children,full=false}:{label:string,children:React.ReactNode,full?:boolean}){const id=useId();const child=isValidElement(children)&&!(children.props as any).id?cloneElement(children as React.ReactElement<any>,{id}):children;return <div className={'field '+(full?'full':'')}><label htmlFor={isValidElement(child)?((child.props as any).id||id):undefined}>{label}</label>{child}</div>}
