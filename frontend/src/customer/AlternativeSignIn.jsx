import React, { useEffect, useRef, useState } from 'react';
import { alternateAuthEnabled, startCustomerOtp, verifyCustomerOtp, getGoogleChallenge, signInWithGoogleCredential } from '../services/customerProfile';

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
let googleScriptPromise;
function loadGoogleSdk() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (!googleScriptPromise) {
    googleScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = () => window.google?.accounts?.id
        ? resolve(window.google.accounts.id) : reject(new Error('Google sign-in unavailable.'));
      script.onerror = () => { script.remove(); reject(new Error('Unable to load Google sign-in.')); };
      document.head.appendChild(script);
    }).catch(error => { googleScriptPromise = null; throw error; });
  }
  return googleScriptPromise;
}

export default function AlternativeSignIn({ onSignedIn }) {
  const [channel, setChannel] = useState('email');
  const [value, setValue] = useState('');
  const [sent, setSent] = useState(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const googleButton = useRef(null);
  const mounted = useRef(false);

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  if (!alternateAuthEnabled) return null;

  async function send(event) {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const dest = { [channel]: value.trim() };
      const response = await startCustomerOtp(dest);
      setSent(dest); setCode('');
      setNotice(response.message);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function verify(event) {
    event.preventDefault();
    if (!sent) return;
    setBusy(true); setError('');
    try {
      const session = await verifyCustomerOtp(sent, code);
      onSignedIn(session);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); setCode(''); }
  }

  async function prepareGoogle() {
    setBusy(true); setError(''); setNotice('');
    try {
      const [sdk, challenge] = await Promise.all([loadGoogleSdk(), getGoogleChallenge()]);
      if (!mounted.current || !googleButton.current) return;
      googleButton.current.replaceChildren();
      sdk.initialize({
        client_id: googleClientId, nonce: challenge.hashed_nonce, ux_mode: 'popup',
        callback: async response => {
          if (!mounted.current || !response?.credential) return;
          setBusy(true);
          try { onSignedIn(await signInWithGoogleCredential(response.credential, challenge.nonce)); }
          catch (err) { setError(err.message); googleButton.current?.replaceChildren(); }
          finally { if (mounted.current) setBusy(false); }
        }
      });
      sdk.renderButton(googleButton.current, { theme: 'outline', size: 'large', text: 'signin_with' });
    } catch (err) { setError(err.message); }
    finally { if (mounted.current) setBusy(false); }
  }

  return (
    <div className="es-account-form" style={{ marginTop: '24px' }}>
      <h3>Sign in with a verification code</h3>
      {!sent ? (
        <form onSubmit={send} className="es-account-form">
          <label>Delivery method
            <select value={channel} onChange={event => { setChannel(event.target.value); setValue(''); }}>
              <option value="email">Email</option>
              <option value="phone">Linked mobile number</option>
            </select>
          </label>
          <label>{channel === 'email' ? 'Email address' : 'Mobile number with country code'}
            <input value={value} onChange={event => setValue(event.target.value)} type={channel === 'email' ? 'email' : 'tel'} required />
          </label>
          <button className="btn btn-ghost" disabled={busy} type="submit">Send code</button>
        </form>
      ) : (
        <form onSubmit={verify} className="es-account-form">
          <label>Verification code
            <input value={code} onChange={event => setCode(event.target.value)} autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6,10}" required />
          </label>
          <button className="btn btn-primary" disabled={busy} type="submit">Verify code</button>
          <button className="btn btn-ghost" disabled={busy} type="button" onClick={() => { setSent(null); setCode(''); setNotice(''); }}>Change destination</button>
        </form>
      )}
      {googleClientId && <><button type="button" disabled={busy} className="btn btn-ghost" onClick={prepareGoogle}>Prepare Google sign-in</button><div ref={googleButton} /></>}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
