'use client'
import {useEffect,useState} from 'react'
import {COUNTRY_CODES,splitPhone,joinPhone} from '@/lib/orderForm'

// Phone number with a country code picker (default Malaysia +60). The value is stored as +60123456789.
// "None" means the customer gave no number: the value is empty and the page knows it was left out on purpose.
const NONE='none'
export default function PhoneInput({value,onChange,none,onNone,required,placeholder,id}:{value:string,onChange:(v:string)=>void,none:boolean,onNone:(v:boolean)=>void,required?:boolean,placeholder?:string,id?:string}){
 const parsed=splitPhone(value)
 const [code,setCode]=useState(parsed.code),[local,setLocal]=useState(parsed.local)
 // Follow outside changes (loading an order, paste-fill) without fighting the user's typing.
 useEffect(()=>{if(joinPhone(code,local)!==value){const p=splitPhone(value);setCode(p.code);setLocal(p.local)}},[value])
 return <div className="phoneInput"><select aria-label="Country code" value={none?NONE:code} onChange={e=>{if(e.target.value===NONE){onNone(true);onChange('');return}if(none)onNone(false);setCode(e.target.value);onChange(joinPhone(e.target.value,local))}}><option value={NONE}>None</option>{COUNTRY_CODES.map(c=><option key={c.code} value={c.code}>{c.label}</option>)}{!COUNTRY_CODES.some(c=>c.code===code)&&<option value={code}>{code}</option>}</select><input id={id} type="tel" inputMode="tel" required={required&&!none} disabled={none} value={none?'':local} onChange={e=>{setLocal(e.target.value);onChange(joinPhone(code,e.target.value))}} placeholder={none?'No phone number':placeholder}/></div>
}
