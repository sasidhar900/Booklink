import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';

export default function AccountLink({ action }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const label = { verify: 'Verify email', forgot: 'Send reset link', reset: 'Save new password' }[action];
  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    try {
      await api.post('/auth/' + action, { ...data, code: window.location.hash.slice(1) });
      if (action === 'forgot') setStatus('If this account exists, a reset link has been sent.');
      else {
        if (action === 'reset') window.dispatchEvent(new Event('session-ended'));
        window.location.replace(action === 'verify' ? '/settings' : '/login');
      }
    } catch (err) { setStatus(err.response?.data?.error || 'Could not complete request. Try again.'); }
    finally { setBusy(false); }
  }
  return (
    <main className="max-w-md mx-auto py-16 px-5 space-y-5">
      <h1 className="text-2xl font-bold">{label}</h1>
      <form onSubmit={submit} className="space-y-4">
        {action === 'forgot' && <input className="border rounded p-3 w-full" required name="email" type="email" placeholder="Email" />}
        {action === 'reset' && <>
          <input className="border rounded p-3 w-full" required minLength={10} name="password" type="password" placeholder="New password (10+ characters)" />
          <input className="border rounded p-3 w-full" required name="confirmPassword" type="password" placeholder="Confirm new password" />
        </>}
        <button disabled={busy} className="bg-blue-600 text-white rounded px-4 py-2">{label}</button>
      </form>
      <p role="status">{status}</p>
      <Link className="text-blue-700" to="/login">Back to sign in</Link>
    </main>
  );
}
