'use client'
import {useState} from 'react'

const pad=(n:number)=>String(n).padStart(2,'0')
const key=(y:number,m:number,d:number)=>`${y}-${pad(m+1)}-${pad(d)}`
const weekdays=['Sun','Mon','Tue','Wed','Thu','Fri','Sat']

export const dayLabel=(day:string)=>new Date(day+'T00:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})

// One month at a time: tap a day to choose it, tap the arrows to change month. Nothing to drag.
export default function DayPicker({value,onPick,label}:{value:string;onPick:(day:string)=>void;label:string}){
 const now=new Date()
 const today=key(now.getFullYear(),now.getMonth(),now.getDate())
 const [month,setMonth]=useState(()=>(value||today).slice(0,7))
 const [y,m]=[Number(month.slice(0,4)),Number(month.slice(5,7))-1]
 const move=(by:number)=>{const d=new Date(y,m+by,1);setMonth(`${d.getFullYear()}-${pad(d.getMonth()+1)}`)}
 const blanks=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate()
 return <div className="dayPicker" role="group" aria-label={label}>
  <div className="dayPickerHead">
   <button type="button" aria-label="Previous month" onClick={()=>move(-1)}>‹</button>
   <strong aria-live="polite">{new Date(y,m,1).toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</strong>
   <button type="button" aria-label="Next month" onClick={()=>move(1)}>›</button>
  </div>
  <div className="dayPickerGrid">
   {weekdays.map(w=><span key={w} aria-hidden="true">{w}</span>)}
   {Array.from({length:days},(_,i)=>{const day=key(y,m,i+1);return <button type="button" key={day} style={i===0?{gridColumnStart:blanks+1}:undefined} className={`${day===value?'on':''} ${day===today?'isToday':''}`} aria-pressed={day===value} aria-current={day===today?'date':undefined} aria-label={new Date(y,m,i+1).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})} onClick={()=>onPick(day)}>{i+1}</button>})}
  </div>
 </div>
}
