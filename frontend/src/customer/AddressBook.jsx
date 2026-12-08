import React, { useEffect, useState } from 'react';
import { createCustomerAddress, deleteCustomerAddress, listCustomerAddresses, setDefaultCustomerAddress, updateCustomerAddress } from '../services/customerAddresses';

const empty = { label:'Home', full_name:'', phone:'', address_line1:'', address_line2:'', locality:'', landmark:'', city:'', state:'', postal_code:'', is_default:false };
const labels = ['Home','Work','Other'];

export default function AddressBook() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function reload() {
    try { setItems(await listCustomerAddresses()); setError(''); }
    catch (e) { setError(e.message || 'Unable to load addresses.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { let active = true; listCustomerAddresses().then(x => { if(active) setItems(x); }).catch(e => { if(active) setError(e.message || 'Unable to load addresses.'); }).finally(() => { if(active) setLoading(false); }); return () => { active = false; }; }, []);

  function change(e) { const {name,value,checked,type}=e.target; setForm(f=>({...f,[name]:type==='checkbox'?checked:value})); }
  function add() { setEditing(null); setForm({...empty,is_default:items.length===0}); setOpen(true); setError(''); setNotice(''); }
  function edit(a) { setEditing(a.id); setForm({...empty,...a,address_line2:a.address_line2||'',landmark:a.landmark||''}); setOpen(true); setError(''); setNotice(''); }
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(''); setNotice('');
    const payload={...form,full_name:form.full_name.trim(),phone:form.phone.trim(),address_line1:form.address_line1.trim(),address_line2:form.address_line2.trim()||null,locality:form.locality.trim(),landmark:form.landmark.trim()||null,city:form.city.trim(),state:form.state.trim(),postal_code:form.postal_code.trim()};
    try { if(editing) await updateCustomerAddress(editing,payload); else await createCustomerAddress(payload); await reload(); setOpen(false); setForm(empty); setNotice(editing?'Address updated.':'Address saved.'); setEditing(null); }
    catch(e) { setError(e.message||'Unable to save address.'); } finally { setBusy(false); }
  }
  async function makeDefault(a) { setBusy(true); setError(''); setNotice(''); try { await setDefaultCustomerAddress(a.id); await reload(); setNotice('Default address updated.'); } catch(e) { setError(e.message||'Unable to update default.'); } finally { setBusy(false); } }
  async function remove(a) { if(!window.confirm(`Delete the ${a.label.toLowerCase()} address for ${a.full_name}?`)) return; setBusy(true); setError(''); setNotice(''); try { await deleteCustomerAddress(a.id); await reload(); setNotice('Address deleted.'); } catch(e) { setError(e.message||'Unable to delete address.'); } finally { setBusy(false); } }
  const field=(label,name,props={})=><label className="es-address-field" key={name}><span>{label}</span><input name={name} value={form[name]??''} onChange={change} required {...props}/></label>;

  return <section className="es-account-panel">
    <div className="es-account-panel-heading"><p className="es-account-eyebrow">DELIVERY DETAILS</p><h2>Saved addresses</h2><p>Keep your delivery details ready for a smoother checkout.</p></div>
    {notice && <p role="status" className="es-account-notice es-account-notice-success">{notice}</p>}
    {error && <p role="alert" className="es-account-notice es-account-notice-error">{error}</p>}
    {!open && <div className="es-address-toolbar"><span className="es-account-muted">{items.length} saved {items.length===1?'address':'addresses'}</span><button className="btn btn-primary" type="button" onClick={add} disabled={busy}>+ Add address</button></div>}
    {open && <form className="es-address-form" onSubmit={submit}>
      <div className="es-address-form-heading"><h3>{editing?'Edit address':'Add a new address'}</h3><button className="btn btn-ghost" type="button" onClick={()=>setOpen(false)} disabled={busy}>Cancel</button></div>
      <div className="es-address-grid">
        <label className="es-address-field"><span>Address label</span><select name="label" value={form.label} onChange={change}>{labels.map(x=><option key={x}>{x}</option>)}</select></label>
        {field('Full name','full_name',{autoComplete:'name',maxLength:120})}
        {field('Mobile number','phone',{type:'tel',autoComplete:'tel',minLength:7,maxLength:30})}
        {field('House / flat number and street','address_line1',{autoComplete:'address-line1',maxLength:200,className:'es-address-wide'})}
        {field('Apartment / suite (optional)','address_line2',{autoComplete:'address-line2',maxLength:200,required:false,className:'es-address-wide'})}
        {field('Area / locality','locality',{maxLength:120})}
        {field('Landmark (optional)','landmark',{maxLength:120,required:false})}
        {field('City','city',{autoComplete:'address-level2',maxLength:100})}
        {field('State','state',{autoComplete:'address-level1',maxLength:100})}
        {field('PIN code','postal_code',{inputMode:'numeric',autoComplete:'postal-code',pattern:'[0-9]{6}',minLength:6,maxLength:6})}
      </div>
      <label className="es-address-default-toggle"><input type="checkbox" name="is_default" checked={Boolean(form.is_default)} onChange={change}/><span>Set as my default delivery address</span></label>
      <button className="btn btn-primary" type="submit" disabled={busy}>{busy?'Saving…':editing?'Save address':'Add address'}</button>
    </form>}
    {loading ? <p className="es-account-muted" role="status">Loading saved addresses…</p> : <div className="es-address-list">
      {items.map(a=><article className="es-address-card" key={a.id}>
        <div className="es-address-card-top"><div className="es-address-label-line"><span className="es-address-label">{a.label}</span>{a.is_default&&<span className="es-account-status">Default</span>}</div><strong>{a.full_name}</strong><span>{a.phone}</span></div>
        <p className="es-address-lines">{a.address_line1}{a.address_line2?`, ${a.address_line2}`:''}<br/>{a.locality}{a.landmark?`, near ${a.landmark}`:''}<br/>{a.city}, {a.state} – {a.postal_code}</p>
        <div className="es-address-actions">{!a.is_default&&<button className="btn btn-ghost" type="button" disabled={busy} onClick={()=>makeDefault(a)}>Set as default</button>}<button className="btn btn-ghost" type="button" disabled={busy} onClick={()=>edit(a)}>Edit</button><button className="es-address-delete" type="button" disabled={busy} onClick={()=>remove(a)}>Delete</button></div>
      </article>)}
      {!items.length&&!open&&<div className="es-address-empty"><h3>No saved addresses yet</h3><p>Add a delivery address so it's ready when you place your next order.</p><button className="btn btn-ghost" type="button" onClick={add}>Add your first address</button></div>}
    </div>}
  </section>;
}
