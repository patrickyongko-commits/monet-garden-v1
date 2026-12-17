'use client'
import {useEffect,useState} from 'react'
import Shell from '@/components/Shell'
import BannerMedia from '@/components/BannerMedia'
import {supabase} from '@/lib/supabase'
import {useRouter} from 'next/navigation'
const db=supabase
export default function AdminPage(){
 const router=useRouter()
 const [pw,setPw]=useState({current:'',next:'',confirm:''}),[pwBusy,setPwBusy]=useState(false),[pwMsg,setPwMsg]=useState<{ok:boolean,text:string}|null>(null),[showPw,setShowPw]=useState(false)
 const [checking,setChecking]=useState(true),[allowed,setAllowed]=useState(false),[busy,setBusy]=useState(false),[uploading,setUploading]=useState<'dashboard'|'login'|null>(null),[message,setMessage]=useState(''),[videoUrl,setVideoUrl]=useState(''),[imageUrl,setImageUrl]=useState(''),[loginVideoUrl,setLoginVideoUrl]=useState('')
 async function refresh(){const [{data:files},{data:loginFiles}]=await Promise.all([db.storage.from('brand-videos').list('dashboard',{limit:30}),db.storage.from('brand-videos').list('login',{limit:20})]);const video=files?.find((f:any)=>f.name==='brand-video.mp4'),photo=files?.find((f:any)=>f.name==='brand-image.jpg'),loginVideo=loginFiles?.find((f:any)=>f.name==='login-video.mp4');if(video){const {data}=db.storage.from('brand-videos').getPublicUrl('dashboard/brand-video.mp4');setVideoUrl(data.publicUrl+'?v='+Date.now())}else setVideoUrl('');if(photo){const {data}=db.storage.from('brand-videos').getPublicUrl('dashboard/brand-image.jpg');setImageUrl(data.publicUrl+'?v='+Date.now())}else setImageUrl('');if(loginVideo){const {data}=db.storage.from('brand-videos').getPublicUrl('login/login-video.mp4');setLoginVideoUrl(data.publicUrl+'?v='+Date.now())}else setLoginVideoUrl('')}
 useEffect(()=>{(async()=>{const {data:{user}}=await db.auth.getUser();if(!user){router.replace('/');return}const {data:profile}=await db.from('profiles').select('role').eq('id',user.id).maybeSingle();if(profile?.role!=='admin'){router.replace('/');return}setAllowed(true);setChecking(false);await refresh()})()},[])
 async function uploadMedia(kind:'dashboard'|'login',file:File){
  setMessage('');
  if(!['video/mp4','video/webm','video/quicktime'].includes(file.type)){setMessage('Please upload MP4, WebM or MOV video.');return}
  if(file.size>100*1024*1024){setMessage('Video maximum is 100 MB.');return}
  setBusy(true);setUploading(kind);
  const path=kind==='dashboard'?'dashboard/brand-video.mp4':'login/login-video.mp4';
  const {error}=await db.storage.from('brand-videos').upload(path,file,{upsert:true,contentType:file.type,cacheControl:'60'});
  if(error)setMessage(error.message);else{setMessage(kind==='dashboard'?'Dashboard cover video updated.':'Login page video updated.');await refresh()}
  setBusy(false);setUploading(null)
 }
 async function remove(kind:'dashboard'|'login'){
  const path=kind==='dashboard'?'dashboard/brand-video.mp4':'login/login-video.mp4';
  const {error}=await db.storage.from('brand-videos').remove([path]);
  if(error)setMessage(error.message);else{setMessage(kind==='dashboard'?'Dashboard video removed.':'Login video removed.');await refresh()}
 }
 async function changePassword(e:React.FormEvent){
  e.preventDefault();if(pwBusy)return;setPwMsg(null)
  if(pw.next.length<8){setPwMsg({ok:false,text:'Use at least 8 characters for the new password.'});return}
  if(pw.next!==pw.confirm){setPwMsg({ok:false,text:'The two new passwords do not match.'});return}
  if(pw.next===pw.current){setPwMsg({ok:false,text:'Choose a password that is different from the current one.'});return}
  setPwBusy(true)
  // Check the current password first, so someone using an unlocked computer can't change it.
  const {data:{user}}=await db.auth.getUser()
  const {error:checkError}=await db.auth.signInWithPassword({email:user?.email||'',password:pw.current})
  if(checkError){setPwBusy(false);setPwMsg({ok:false,text:'The current password is incorrect.'});return}
  const {error}=await db.auth.updateUser({password:pw.next})
  setPwBusy(false)
  if(error)setPwMsg({ok:false,text:error.message})
  else{setPw({current:'',next:'',confirm:''});setPwMsg({ok:true,text:'Password changed. Use the new password next time you sign in.'})}
 }
 if(checking)return <Shell active="Settings"><div className="card">Checking administrator access…</div></Shell>
 if(!allowed)return null
 return <Shell active="Settings"><div className="top pageBanner"><BannerMedia focus="center 50%"/><div><span className="eyebrow">MONET GARDEN · ADMINISTRATION</span><div className="title">Settings</div><div className="sub">Your account password and the video branding for Dashboard and Login.</div></div></div>
  {message&&<div className="msg">{message}</div>}
  <section className="adminUploadPanel settingsPasswordCard"><div className="settingsVideoHeader"><div><h2>Change Password</h2><p className="sub">For the account you are signed in with. You stay signed in after changing it.</p></div><span className="settingsVideoTag">ACCOUNT</span></div>
   <form className="settingsPasswordForm" onSubmit={changePassword}>
    <div className="field"><label htmlFor="pw-current">Current Password</label><input id="pw-current" type={showPw?'text':'password'} autoComplete="current-password" value={pw.current} onChange={e=>setPw({...pw,current:e.target.value})} required/></div>
    <div className="field"><label htmlFor="pw-new">New Password</label><input id="pw-new" type={showPw?'text':'password'} autoComplete="new-password" minLength={8} value={pw.next} onChange={e=>setPw({...pw,next:e.target.value})} required/><small className="sub">At least 8 characters. Avoid using your email or the company name.</small></div>
    <div className="field"><label htmlFor="pw-confirm">Confirm New Password</label><input id="pw-confirm" type={showPw?'text':'password'} autoComplete="new-password" minLength={8} value={pw.confirm} onChange={e=>setPw({...pw,confirm:e.target.value})} required/></div>
    <label className="settingsShowPw"><input type="checkbox" checked={showPw} onChange={e=>setShowPw(e.target.checked)}/> Show passwords</label>
    {pwMsg&&<div className={pwMsg.ok?'loginNotice':'loginError'} role={pwMsg.ok?'status':'alert'}>{pwMsg.text}</div>}
    <button type="submit" className="primary" disabled={pwBusy}>{pwBusy?'Saving…':'Change Password'}</button>
   </form>
  </section>
  <div className="settingsVideoGrid">
   <section className="adminUploadPanel settingsVideoCard"><div className="settingsVideoHeader"><div><h2>Dashboard Cover Video</h2><p className="sub">The large video banner shown on the Dashboard. No text overlay is placed over the video.</p></div><span className="settingsVideoTag">01 · DASHBOARD</span></div>
    <label className="adminUploadButton">{uploading==='dashboard'?'Uploading…':'↑ Upload Dashboard Video'}<input type="file" accept="video/mp4,video/webm,video/quicktime" disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(file)uploadMedia('dashboard',file);e.currentTarget.value=''}}/></label><p className="sub">MP4, WebM or MOV · Max 100 MB</p>
    {videoUrl?<div className="adminMediaItem"><video src={videoUrl} controls muted playsInline/><div className="adminMediaItemInfo"><span>Dashboard Cover Video</span><button className="danger" onClick={()=>remove('dashboard')}>Remove</button></div></div>:<div className="settingsVideoEmpty">No Dashboard video uploaded</div>}
   </section>
   <section className="adminUploadPanel settingsVideoCard"><div className="settingsVideoHeader"><div><h2>Login Page Background Video</h2><p className="sub">A separate background video for the Login Page. It does not replace the Dashboard cover.</p></div><span className="settingsVideoTag">02 · LOGIN</span></div>
    <label className="adminUploadButton">{uploading==='login'?'Uploading…':'↑ Upload Login Video'}<input type="file" accept="video/mp4,video/webm,video/quicktime" disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(file)uploadMedia('login',file);e.currentTarget.value=''}}/></label><p className="sub">MP4, WebM or MOV · Max 100 MB</p>
    {loginVideoUrl?<div className="adminMediaItem"><video src={loginVideoUrl} controls muted playsInline/><div className="adminMediaItemInfo"><span>Login Page Video</span><button className="danger" onClick={()=>remove('login')}>Remove</button></div></div>:<div className="settingsVideoEmpty">No Login Page video uploaded</div>}
   </section>
  </div></Shell>
}
