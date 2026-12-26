import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminAPI } from '../services/api';

export default function AdminPanel() {
  const [closed, filter] = useState(false);
  const [rows, set] = useState(null);
  const [error, warn] = useState('');
  const [busy, wait] = useState(false);
  const [tick, refresh] = useState(0);
  useEffect(() => {
    let live = true;
    set(null);
    adminAPI.reports(closed).then(({ data }) => {
      if (live) set(data.reports);
    }).catch(() => { if (live) warn('Unable to load reports. Try refreshing.'); });
    return () => { live = false; };
  }, [closed, tick]);

  async function resolve(row, resolution) {
    if (resolution === 'paused' && !confirm('Hide this listing from the marketplace? Its owner can edit and resume it.')) return;
    wait(true);
    warn('');
    try { await adminAPI.resolve(row, resolution); }
    catch (err) { warn(err.response?.data?.error || 'Could not close this report.'); }
    finally { wait(false); refresh(n => n + 1); }
  }

  return <main className="wrap market dashboard">
    <h1 className="heading">Reports</h1>
    <div className="actions mt-6">
      {[false, true].map(value => <button key={String(value)} className={closed === value ? 'btn' : 'btn outline'}
        onClick={() => { filter(value); warn(''); }}>{value ? 'Closed' : 'Open'}</button>)}
      <button onClick={() => { warn(''); refresh(n => n + 1); }}>Refresh</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {!rows && !error && <p>Loading reports…</p>}
    {rows?.length === 0 && <p className="empty">No {closed ? 'closed' : 'open'} reports.</p>}
    {rows?.map(row => <article className="panel trade break-words" key={row._id}>
      <span className="kicker">{row.kind} · {new Date(row.updatedAt).toLocaleString()}</span>
      <h3>{row.book ? <Link to={'/books/' + row.book}>{row.title}</Link> : 'Conversation ' + row.conversation}</h3>
      <p>{row.reporter?.name || 'Former reader'} reported {row.reported?.name || 'a former reader'}</p>
      <p>{row.reason}</p>
      {closed ? <b>Resolution · {row.resolution}</b> : <fieldset disabled={busy} className="actions">
        <button className="btn" onClick={() => resolve(row, 'reviewed')}>Mark reviewed</button>
        <button onClick={() => resolve(row, 'dismissed')}>Dismiss</button>
        {row.book && <button className="danger" onClick={() => resolve(row, 'paused')}>Pause listing</button>}
      </fieldset>}
    </article>)}
  </main>;
}
