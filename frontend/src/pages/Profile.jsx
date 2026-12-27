import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';
import { Link } from 'react-router-dom';

export default function Profile() {
  const { user, editProfile, logout } = useAuth();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(action, message) {
    setBusy(true);
    try {
      await action();
      setStatus(message);
    } catch (err) { setStatus(err.response?.data?.error || 'Request failed. Try again.'); }
    finally { setBusy(false); }
  }
  return (
    <main className="max-w-lg mx-auto px-5 py-10 space-y-5">
      <h1 className="text-2xl font-bold">Account settings</h1>
      <p>{user.email} · {user.accountVerified ? 'Verified' : 'Unverified'}</p>
      {!user.accountVerified && <div className="bg-amber-50 p-4 rounded-lg space-y-2">
        <p>Verify your email to list books and make offers. Open the email link and confirm verification, then refresh this page.</p>
        {location.hostname === 'booklink-70w9.onrender.com' && <p>This preview can send verification links only to the address used to sign in to Resend. For another address, sign out and register with that email instead.</p>}
        {import.meta.env.DEV && <p>For local testing without SMTP, check the backend terminal.</p>}
        <button disabled={busy} className="text-blue-700 underline" onClick={() => run(() => api.post('/auth/resend'), 'New link sent.')}>Resend verification link</button>
      </div>}
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        run(() => editProfile(fields), 'Profile saved.');
      }}>
        {Object.entries({ name: 'Full name', city: 'City', college: 'College (optional)', phone: 'Private phone (optional)', profileImage: 'Profile image URL (HTTPS, optional)' }).map(([key, label]) =>
          <label key={key} className="block">{label}
            <input className="block w-full border rounded p-2 mt-1" name={key} defaultValue={user[key]} maxLength={200} required={['name','city'].includes(key)} />
          </label>)}
        <button disabled={busy} className="bg-blue-600 text-white rounded px-4 py-2">Save changes</button>
      </form>
      <p role="status">{status}</p>
      <Link className="block text-blue-700" to="/forgot">Reset password</Link>
      <button disabled={busy} className="text-red-700" onClick={() => run(() => logout(true), '')}>Sign out on all devices</button>
    </main>
  );
}
