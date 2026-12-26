import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  clearAuthSession,
  getMyProfile,
  readAuthSession,
  signInCustomer,
  signUpCustomer,
  updateMyProfile,
} from '../services/customerProfile';
import AddressBook from './AddressBook';
import AlternativeSignIn from './AlternativeSignIn';
import CommerceSyncPanel from './CommerceSyncPanel';

const ACCOUNT_SECTIONS = [
  { id: 'overview', label: 'Overview', description: 'Your account at a glance' },
  { id: 'details', label: 'Personal details', description: 'Your contact information' },
  { id: 'orders', label: 'Orders', description: 'Your order history' },
  { id: 'addresses', label: 'Addresses', description: 'Your saved delivery addresses' },
  { id: 'wishlist', label: 'Wishlist', description: 'Pieces you have saved' },
  { id: 'security', label: 'Sign-in & security', description: 'Your account access' },
];

export default function Account() {
  const [mode, setMode] = useState('login');
  const [section, setSection] = useState('overview');
  const [session, setSession] = useState(() => readAuthSession());
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ email: '', password: '', full_name: '', phone: '' });
  const [profileForm, setProfileForm] = useState({ full_name: '', phone: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const profileLoading = Boolean(session?.access_token && !profile && !error);

  useEffect(() => {
    if (!session?.access_token) return undefined;
    let active = true;
    getMyProfile()
      .then((data) => {
        if (!active) return;
        setProfile(data);
        setProfileForm({ full_name: data.full_name || '', phone: data.phone || '' });
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 401) {
          clearAuthSession();
          setSession(null);
        }
        setError(err.message || 'Unable to load your account details.');
      })
      .finally(() => {
          // No state update required; loading is derived from profile and error.
        });
    return () => { active = false; };
  }, [session?.access_token]);

  const updateField = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));
  const updateProfileField = (key) => (event) =>
    setProfileForm((current) => ({ ...current, [key]: event.target.value }));

  async function handleAuth(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (mode === 'signup') {
        const result = await signUpCustomer({
          email: form.email.trim(),
          password: form.password,
          full_name: form.full_name.trim() || null,
          phone: form.phone.trim() || null,
        });
        setMessage(result.message || (result.email_confirmation_required
          ? 'Account created. Please confirm your email before signing in.'
          : 'Account created. You can now sign in.'));
        setMode('login');
      } else {
        const nextSession = await signInCustomer({
          email: form.email.trim(),
          password: form.password,
        });
        setSession(nextSession);
        setSection('overview');
        setMessage('You are signed in.');
      }
    } catch (err) {
      setError(err.message || 'Unable to complete your request.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProfile(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const updated = await updateMyProfile({
        full_name: profileForm.full_name.trim(),
        phone: profileForm.phone.trim() || null,
      });
      setProfile(updated);
      setProfileForm({
        full_name: updated.full_name || '',
        phone: updated.phone || '',
      });
      setMessage('Your profile has been saved.');
    } catch (err) {
      setError(err.message || 'Unable to save your profile.');
    } finally {
      setBusy(false);
    }
  }

  function handleSignOut() {
    clearAuthSession();
    setSession(null);
    setProfile(null);
    setSection('overview');
    setMessage('You have signed out.');
    setError('');
  }

  const input = (label, props) => (
    <label className="es-account-field">
      <span>{label}</span>
      <input {...props} />
    </label>
  );

  const displayName = profile?.full_name?.trim()
    || session?.user?.user_metadata?.full_name
    || session?.user?.email?.split('@')[0]
    || 'there';

  function renderSection() {
    if (section === 'details') {
      return (
        <section className="es-account-panel" aria-labelledby="es-account-panel-title">
          <div className="es-account-panel-heading">
            <p className="es-account-eyebrow">YOUR PROFILE</p>
            <h2 id="es-account-panel-title">Personal details</h2>
            <p>Keep your contact information up to date for a seamless shopping experience.</p>
          </div>
          {profileLoading ? (
            <p className="es-account-muted" role="status">Loading your details…</p>
          ) : (
            <form onSubmit={handleSaveProfile} className="es-account-form">
              {input('Full name', {
                value: profileForm.full_name,
                onChange: updateProfileField('full_name'),
                autoComplete: 'name',
                maxLength: 120,
                required: true,
              })}
              {input('Mobile number', {
                value: profileForm.phone,
                onChange: updateProfileField('phone'),
                autoComplete: 'tel',
                maxLength: 30,
                type: 'tel',
              })}
              {input('Email address', {
                value: profile?.email || session?.user?.email || '',
                readOnly: true,
                type: 'email',
                autoComplete: 'email',
              })}
              <div className="es-account-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}
        </section>
      );
    }

    if (section === 'security') {
      return (
        <section className="es-account-panel" aria-labelledby="es-account-panel-title">
          <div className="es-account-panel-heading">
            <p className="es-account-eyebrow">ACCOUNT ACCESS</p>
            <h2 id="es-account-panel-title">Sign-in & security</h2>
            <p>Your account sign-in is managed securely through Eternal Sundari authentication.</p>
          </div>
          <div className="es-account-info-row">
            <div><strong>Email address</strong><span>{profile?.email || session?.user?.email || '—'}</span></div>
            <span className="es-account-status">Signed in</span>
          </div>
          <p className="es-account-muted">Password changes and additional security controls are not available in this section yet.</p>
          <button type="button" className="btn btn-ghost" onClick={handleSignOut}>Sign out of this account</button>
        </section>
      );
    }

    if (section === 'addresses') {
      return <AddressBook />;
    }

    if (section === 'orders' || section === 'addresses' || section === 'wishlist') {
      const comingSoon = {
        orders: {
          eyebrow: 'YOUR PURCHASES',
          title: 'Order history',
          body: 'Your orders will appear here once order history is connected to your account.',
        },
        addresses: {
          eyebrow: 'DELIVERY DETAILS',
          title: 'Saved addresses',
          body: 'Address management will be available here when the address book feature is connected.',
        },
        wishlist: {
          eyebrow: 'YOUR EDIT',
          title: 'Wishlist',
          body: 'Your saved pieces can be shown here once the wishlist is connected to this account dashboard.',
        },
      }[section];
      return (
        <section className="es-account-panel es-account-empty" aria-labelledby="es-account-panel-title">
          <p className="es-account-eyebrow">{comingSoon.eyebrow}</p>
          <h2 id="es-account-panel-title">{comingSoon.title}</h2>
          <p>{comingSoon.body}</p>
          <span className="es-account-status es-account-status-muted">Coming soon</span>
          <div><button type="button" className="btn btn-ghost" onClick={() => setSection('overview')}>Back to overview</button></div>
        </section>
      );
    }

    return (
      <section className="es-account-overview" aria-labelledby="es-account-overview-title">
        <div className="es-account-welcome">
          <p className="es-account-eyebrow">YOUR ETERNAL SUNDARI</p>
          <h2 id="es-account-overview-title">Welcome back, {displayName}</h2>
          <p>Everything you need for your next favourite find, in one place.</p>
        </div>
        <div className="es-account-quick-grid">
          {ACCOUNT_SECTIONS.filter((item) => item.id !== 'overview').map((item) => (
            <button
              type="button"
              className="es-account-quick-card"
              key={item.id}
              onClick={() => { setSection(item.id); setMessage(''); setError(''); }}
            >
              <span className="es-account-quick-title">{item.label}</span>
              <span className="es-account-quick-description">{item.description}</span>
              <span className="es-account-quick-arrow" aria-hidden="true">↗</span>
            </button>
          ))}
        </div>
        <div className="es-account-profile-summary">
          <div>
            <p className="es-account-eyebrow">ACCOUNT DETAILS</p>
            <strong>{profile?.full_name || 'Add your name'}</strong>
            <span>{profile?.email || session?.user?.email || ''}</span>
          </div>
          <button type="button" className="btn btn-ghost" onClick={() => setSection('details')}>Edit details</button>
        </div>
      </section>
    );
  }

  return (
    <main className="container es-account-page">
      <nav className="collection-hero-breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Atelier</Link> &bull; <span>My Account</span>
      </nav>

      <header className="es-account-page-heading">
        <p className="es-account-eyebrow">ETERNAL SUNDARI</p>
        <h1 className="section-heading">Your Atelier Account</h1>
        <p>A considered space for your details, orders and saved pieces.</p>
      </header>

      {message && <p role="status" className="es-account-notice es-account-notice-success">{message}</p>}
      {error && <p role="alert" className="es-account-notice es-account-notice-error">{error}</p>}

      {session?.access_token ? (
        <div className="es-account-layout">
          <aside className="es-account-sidebar" aria-label="Account navigation">
            <div className="es-account-member">
              <div className="es-account-avatar" aria-hidden="true">
                {displayName.slice(0, 1).toUpperCase()}
              </div>
              <div className="es-account-member-copy">
                <strong>{displayName}</strong>
                <span>{profile?.customer_id || 'Customer account'}</span>
              </div>
            </div>
            <nav className="es-account-nav" aria-label="Account sections">
              {ACCOUNT_SECTIONS.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`es-account-nav-item${section === item.id ? ' is-active' : ''}`}
                  aria-current={section === item.id ? 'page' : undefined}
                  onClick={() => { setSection(item.id); setMessage(''); setError(''); }}
                >
                  <span>{item.label}</span><span aria-hidden="true">›</span>
                </button>
              ))}
            </nav>
            <button type="button" className="es-account-signout" onClick={handleSignOut}>Sign out</button>
          </aside>
          <div className="es-account-content">{renderSection()}<CommerceSyncPanel key={session.user?.id || "customer"} accessToken={session.access_token} /></div>
        </div>
      ) : (
        <section className="es-account-auth-card">
          <div className="es-account-auth-tabs" role="tablist" aria-label="Account access">
            <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'is-active' : ''} onClick={() => { setMode('login'); setError(''); setMessage(''); }}>Sign In</button>
            <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'is-active' : ''} onClick={() => { setMode('signup'); setError(''); setMessage(''); }}>Create Account</button>
          </div>
          <div className="es-account-panel-heading">
            <p className="es-account-eyebrow">WELCOME TO THE ATELIER</p>
            <h2>{mode === 'signup' ? 'Create your account' : 'Welcome back'}</h2>
            <p>{mode === 'signup' ? 'Create an account to make your shopping experience personal.' : 'Sign in to manage your account and discover your saved details.'}</p>
          </div>
          <form onSubmit={handleAuth} className="es-account-form">
            {mode === 'signup' && input('Full name', { value: form.full_name, onChange: updateField('full_name'), autoComplete: 'name', maxLength: 120, required: true })}
            {input('Email address', { value: form.email, onChange: updateField('email'), type: 'email', autoComplete: 'email', required: true })}
            {mode === 'signup' && input('Mobile number (optional)', { value: form.phone, onChange: updateField('phone'), type: 'tel', autoComplete: 'tel', maxLength: 30 })}
            {input('Password', { value: form.password, onChange: updateField('password'), type: 'password', autoComplete: mode === 'signup' ? 'new-password' : 'current-password', minLength: mode === 'signup' ? 8 : 1, maxLength: 128, required: true })}
            <button type="submit" className="btn btn-primary es-account-submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create Account' : 'Sign In'}</button>
          </form>
          <AlternativeSignIn onSignedIn={nextSession => { setSession(nextSession); setSection('overview'); setMessage('You are signed in.'); }} />
          <p className="es-account-auth-footnote">Your account is handled securely through the Eternal Sundari backend.</p>
        </section>
      )}

      <div className="es-account-footer-link"><Link to="/collections" className="btn btn-ghost">Explore Collections</Link></div>
    </main>
  );
}
