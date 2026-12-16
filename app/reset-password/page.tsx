'use client'
import Image from 'next/image'
import React, {useEffect, useState} from 'react'
import {supabase} from '@/lib/supabase'

const db = supabase

// Landing page for the link in the "reset password" email.
// Supabase signs the person in from the link, then they choose a new password here.
export default function ResetPassword() {
  const [ready, setReady] = useState(false)
  const [checking, setChecking] = useState(true)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    const {data} = db.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || session) setReady(true)
      setChecking(false)
    })
    db.auth.getSession().then(({data: {session}}) => {
      if (session) setReady(true)
      setChecking(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setMsg('')
    if (password.length < 8) { setMsg('Use at least 8 characters.'); return }
    if (password !== confirm) { setMsg('The two passwords do not match.'); return }
    setBusy(true)
    const {error} = await db.auth.updateUser({password})
    setBusy(false)
    if (error) setMsg(error.message)
    else setDone(true)
  }

  return <main className="loginPage resetPage">
    <section className="loginVisual" aria-hidden="true">
      <img className="loginVisualPoster" src="/login-poster.webp" alt=""/>
    </section>
    <section className="loginPanel">
      <div className="loginPanelInner">
        <div className="loginLogoWrap">
          <Image src="/logo.png" alt="MONET GARDEN logo" width={54} height={54} priority/>
          <div className="loginLogoText"><strong>MONET GARDEN SDN BHD</strong><span>WHOLESALE &amp; RETAIL TRADE OF FLOWERS</span></div>
        </div>
        <div className="loginEyebrow">Password help</div>
        {done ? <>
          <h2 className="loginTitle">Password<br/>updated.</h2>
          <p className="loginSubtitle">You can now use your new password to sign in.</p>
          <a className="loginSubmit loginSubmitLink" href="/">Go to dashboard</a>
        </> : checking ? <>
          <h2 className="loginTitle">Checking your<br/>reset link…</h2>
        </> : !ready ? <>
          <h2 className="loginTitle">This link has<br/>expired.</h2>
          <p className="loginSubtitle">Reset links can only be used once and expire after a short time. Request a new one from the sign-in page.</p>
          <a className="loginSubmit loginSubmitLink" href="/">Back to sign in</a>
        </> : <>
          <h2 className="loginTitle">Choose a new<br/>password.</h2>
          <p className="loginSubtitle">Use at least 8 characters. You will stay signed in after saving.</p>
          {msg && <div className="loginError" role="alert">{msg}</div>}
          <form className="loginForm" onSubmit={save}>
            <div className="loginField">
              <label htmlFor="new-password">New password</label>
              <div className="passwordInputWrap">
                <input id="new-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8}/>
                <button type="button" className="showPasswordButton" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
              </div>
            </div>
            <div className="loginField">
              <label htmlFor="confirm-password">Confirm new password</label>
              <input id="confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} required minLength={8}/>
            </div>
            <button type="submit" className="loginSubmit" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
          </form>
        </>}
      </div>
      <div className="loginCopyright">© MONET GARDEN SDN BHD · Internal use only</div>
    </section>
  </main>
}
