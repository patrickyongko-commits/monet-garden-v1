'use client'
import {useCallback,useEffect,useRef,useState} from 'react'

// One confirmation box for the whole portal. Anything that saves on a single tap asks here first,
// and a form with unsaved edits asks here before it closes.
export type Change={label:string;from:string;to:string}
export type FieldValue=[label:string,shown:string,compare?:string]
type Action={value:string;label:string;kind?:'primary'|'danger'}
type Request={title:string;text?:string;changes?:Change[];actions:Action[];cancelLabel:string}

// Compare two snapshots of the same form and list what is different.
export function changedFields(before:FieldValue[],after:FieldValue[]):Change[]{
 const old=new Map(before.map(([label,shown,compare])=>[label,{shown,compare:compare??shown}]))
 return after.flatMap(([label,shown,compare])=>{
  const was=old.get(label)
  if(!was||was.compare===(compare??shown))return []
  return [{label,from:was.shown||'Empty',to:was.shown===shown?'Changed':(shown||'Empty')}]
 })
}

export function useConfirm(){
 const [request,setRequest]=useState<Request|null>(null)
 const answer=useRef<((value:string|null)=>void)|null>(null)
 const box=useRef<HTMLDialogElement|null>(null)
 const safeButton=useRef<HTMLButtonElement|null>(null)

 const ask=useCallback((next:Request)=>new Promise<string|null>(resolve=>{answer.current?.(null);answer.current=resolve;setRequest(next)}),[])
 const finish=useCallback((value:string|null)=>{const reply=answer.current;answer.current=null;setRequest(null);reply?.(value)},[])
 useEffect(()=>{if(request&&box.current&&!box.current.open){box.current.showModal();safeButton.current?.focus({preventScroll:true})}},[request])

 const confirmChange=useCallback(async(text:string,changes:Change[])=>await ask({title:'Save changes?',text,changes,actions:[{value:'save',label:'Confirm Save Changes',kind:'primary'}],cancelLabel:'Cancel'})==='save',[ask])

 const dialog=request&&<dialog ref={box} className="confirmBox" aria-labelledby="confirmTitle" onCancel={e=>{e.preventDefault();finish(null)}} onClick={e=>{if(e.target===e.currentTarget)finish(null)}}>
  <div className="confirmBody">
   <h2 id="confirmTitle">{request.title}</h2>
   {request.text&&<p>{request.text}</p>}
   {!!request.changes?.length&&<dl>{request.changes.map(c=><div key={c.label}><dt>{c.label}</dt><dd><span>{c.from}</span><i aria-label="changes to">→</i><b>{c.to}</b></dd></div>)}</dl>}
   <div className="confirmActions">
    <button type="button" className="btn" ref={safeButton} onClick={()=>finish(null)}>{request.cancelLabel}</button>
    {request.actions.map(a=><button type="button" key={a.value} className={a.kind||'btn'} onClick={()=>finish(a.value)}>{a.label}</button>)}
   </div>
  </div>
 </dialog>
 return {ask,confirmChange,dialog}
}

// Ask before leaving a page with unsaved edits: links inside the portal, the phone's back button, and closing the tab.
// `ask` resolves to true when it is fine to leave.
export function useLeaveGuard(dirty:boolean,ask:()=>Promise<boolean>,go:(href:string)=>void){
 const latest=useRef({dirty,ask,go})
 latest.current={dirty,ask,go}
 const armed=useRef(false),leaving=useRef(false)
 useEffect(()=>{
  // An extra history entry for the same page, so the first "back" stays here and we can ask.
  if(dirty&&!armed.current){armed.current=true;window.history.pushState(window.history.state,'',window.location.href)}
 },[dirty])
 useEffect(()=>{
  const onClick=async(e:MouseEvent)=>{
   if(!latest.current.dirty||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
   const link=(e.target as Element|null)?.closest?.('a[href]') as HTMLAnchorElement|null
   if(!link||link.target==='_blank'||link.hasAttribute('download')||link.origin!==window.location.origin)return
   e.preventDefault();e.stopPropagation()
   const href=link.pathname+link.search+link.hash
   if(await latest.current.ask())latest.current.go(href)
  }
  const onBack=async()=>{
   if(leaving.current||!armed.current)return
   armed.current=false
   if(!latest.current.dirty||await latest.current.ask()){leaving.current=true;window.history.back();return}
   armed.current=true;window.history.pushState(window.history.state,'',window.location.href)
  }
  const onUnload=(e:BeforeUnloadEvent)=>{if(latest.current.dirty&&!leaving.current)e.preventDefault()}
  document.addEventListener('click',onClick,true)
  window.addEventListener('popstate',onBack)
  window.addEventListener('beforeunload',onUnload)
  return()=>{document.removeEventListener('click',onClick,true);window.removeEventListener('popstate',onBack);window.removeEventListener('beforeunload',onUnload)}
 },[])
}
