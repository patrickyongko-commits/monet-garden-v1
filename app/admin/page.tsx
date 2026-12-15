'use client'
import {useEffect,useState} from 'react'
import Shell from '@/components/Shell'
import {supabase} from '@/lib/supabase'
import {useRouter} from 'next/navigation'
const db=supabase
export default function AdminPage(){
 const router=useRouter()
 const [checking,setChecking]=useState(true),[allowed,setAllowed]=useState(false),[busy,setBusy]=useState(false),[uploading,setUploading]=useState<'dashboard'|'login'|null>(null),[message,setMessage]=useState(''),[videoUrl,setVideoUrl]=useState(''),[imageUrl,setImageUrl]=useState(''),[loginVideoUrl,setLoginVideoUrl]=useState('')
 async function refresh(){const [{data:files},{data:loginFiles}]=await Promise.all([db.storage.from('brand-videos').list('dashboard',{limit:30}),db.storage.from('brand-videos').list('login',{limit:20})]);const video=files?.find((f:any)=>f.name==='brand-video.mp4'),photo=files?.find((f:any)=>f.name==='brand-image.jpg'),loginVideo=loginFiles?.find((f:any)=>f.name==='login-video.mp4');if(video){const {data}=db.storage.from('brand-videos').getPublicUrl('dashboard/brand-video.mp4');setVideoUrl(data.publicUrl+'?v='+Date.now())}else setVideoUrl('');if(photo){const {data}=db.storage.from('brand-videos').getPublicUrl('dashboard/brand-image.jpg');setImageUrl(data.publicUrl+'?v='+Date.now())}else setImageUrl('');if(loginVideo){const {data}=db.storage.from('brand-videos').getPublicUrl('login/login-video.mp4');setLoginVideoUrl(data.publicUrl+'?v='+Date.now())}else setLoginVideoUrl('')}
 useEffect(()=>{(async()=>{const {data:{user}}=await db.auth.getUser();if(!user){router.replace('/');return}const {data:profile}=await db.from('profiles').select('role').eq('id',user.id).maybeSingle();if(profile?.role!=='admin'){router.replace('/');return}setAllowed(true);setChecking(false);await refresh()})()},[])
 async function uploadMedia(kind:'dashboard'|'login',file:File){
  setMessage('');
  if(!['video/mp4','video/webm','video/quicktime'].includes(file.type)){setMessage('Please upload MP4, WebM or MOV video.');return}
  if(file.size>100*1024*1024){setMessage('Video maximum is 100 MB.');return}
  setBusy(true);setUploading(kind);
  const path=kind==='dashboard'?'dashboard/brand-video.mp4':'login/login-video.mp4';
  const {error}=await db.storage.from('brand-videos').upload(path,file,{upsert:true,contentType:file.type,cacheControl:'3600'});
  if(error)setMessage(error.message);else{setMessage(kind==='dashboard'?'Dashboard cover video updated.':'Login page video updated.');await refresh()}
  setBusy(false);setUploading(null)
 }
 async function remove(kind:'dashboard'|'login'){
  const path=kind==='dashboard'?'dashboard/brand-video.mp4':'login/login-video.mp4';
  const {error}=await db.storage.from('brand-videos').remove([path]);
  if(error)setMessage(error.message);else{setMessage(kind==='dashboard'?'Dashboard video removed.':'Login video removed.');await refresh()}
 }
 if(checking)return <Shell active="Settings"><div className="card">Checking administrator access…</div></Shell>
 if(!allowed)return null
 return <Shell active="Settings"><div className="top"><div><div className="title">Settings</div><div className="sub">Manage separate video branding for Dashboard and Login.</div></div></div>
  {message&&<div className="msg">{message}</div>}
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
