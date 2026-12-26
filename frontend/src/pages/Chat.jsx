import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useInbox } from '../hooks/useSocket';
import { useAuth } from '../hooks/useAuth';
import { chatAPI } from '../services/api';

const failure = err => err.response?.data?.error || 'Could not complete that action. Refresh Messages and try again.';

export function RequestChat({ book }) {
  const { reasons, threads, userId, retry } = useInbox();
  const navigate = useNavigate();
  const [busy, wait] = useState(false);
  const [error, fail] = useState('');
  const existing = threads?.find(t => t.book === book && t.requester?._id === userId);
  if (existing) return <Link className="btn outline" to={'/chat/' + existing._id}>Chat · {existing.status}</Link>;
  async function submit(e) {
    e.preventDefault();
    wait(true);
    try {
      const { data } = await chatAPI.request({ book, ...Object.fromEntries(new FormData(e.currentTarget)) });
      retry();
      navigate('/chat/' + data.id);
    } catch (err) { fail(failure(err)); wait(false); }
  }
  return <details className="chat-request">
    <summary className="btn outline">Request chat</summary>
    <form onSubmit={submit}>
      <p>One introduction per listing. The owner has seven days to accept.</p>
      <label>Reason<select name="reason" required><option value="">Choose a reason</option>
        {reasons?.map(r => <option key={r}>{r}</option>)}</select></label>
      <label>Introduction (optional)<textarea name="intro" maxLength={160}/></label>
      <button className="btn" disabled={busy || !reasons}>Send chat request</button>
      <p role="alert">{error}</p>
    </form>
  </details>;
}

function History({ thread, userId }) {
  const [messages, set] = useState([]);
  const [loaded, ready] = useState(false);
  const [text, draft] = useState('');
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const [typing, indicate] = useState(false);
  const [version, refresh] = useState(0);
  const lastTyped = useRef(0);
  const log = useRef(null);
  const id = thread._id;
  const last = messages.at(-1)?.sequence;

  useEffect(() => {
    let active = true, timer;
    chatAPI.history(id).then(({ data }) => {
      if (!active) return;
      ready(true);
      set(old => [...old.filter(m => m.sequence < data.messages[0]?.sequence), ...data.messages]);
      const remaining = Date.parse(data.typingUntil) - Date.now();
      indicate(remaining > 0);
      if (remaining > 0) timer = setTimeout(() => indicate(false), remaining);
      if (thread.unread && document.visibilityState === 'visible' && data.messages.length)
        return chatAPI.post(id, 'read', { through: data.messages.at(-1).sequence });
    }).catch(err => { if (active) fail(failure(err)); });
    return () => { active = false; clearTimeout(timer); };
  }, [thread, version, id]);

  useEffect(() => {
    if (last) log.current.scrollTop = log.current.scrollHeight;
  }, [last]);

  async function older() {
    try {
      const { data } = await chatAPI.history(id, messages[0].sequence);
      set(old => [...data.messages.filter(m => m.sequence < old[0].sequence), ...old]);
    } catch (err) { fail(failure(err)); }
  }
  async function send(e) {
    e.preventDefault();
    if (busy || !text.trim()) return;
    wait(true);
    fail('');
    try {
      await chatAPI.post(id, 'messages', { message: text });
      draft('');
      refresh(n => n + 1);
    } catch (err) { fail(failure(err)); }
    finally { wait(false); }
  }
  return <>
    {messages[0]?.sequence > 1 && <button onClick={older}>Load earlier messages</button>}
    <div className="chat-log" role="log" ref={log}>
      {!loaded && <p>Loading messages…</p>}
      {loaded && !messages.length && <p>Chat accepted. You can now message each other.</p>}
      {messages.map(m => <div key={m._id} className={m.senderId === userId ? 'mine' : ''}>
        {m.message}<small>{new Date(m.createdAt).toLocaleString()} {m.senderId === userId && (m.isRead ? '· Read' : '· Sent')}</small>
      </div>)}
    </div>
    <small aria-live="polite">{typing ? 'Typing…' : 'Use the listing to make an offer. Messages cannot change a deal.'}</small>
    <form onSubmit={send}>
      <textarea aria-label="Message" placeholder="Write a message…" maxLength={2000} value={text} disabled={busy}
        onChange={e => {
          draft(e.target.value);
          if (Date.now() - lastTyped.current > 2500) {
            lastTyped.current = Date.now();
            chatAPI.post(id, 'typing').catch(() => {});
          }
        }}/>
      <button className="btn" disabled={busy || !text.trim()}>Send</button>
    </form>
    <p role="alert">{error}</p>
  </>;
}

function Thread({ thread: t, userId }) {
  const { retry } = useInbox();
  const [notice, show] = useState('');
  const [busy, wait] = useState(false);
  const incoming = t.recipient?._id === userId;
  async function act(action) {
    if (action === 'block' && !confirm('Permanently close all chats with this reader and prevent further chat requests?')) return;
    const reason = action === 'report' && prompt('What happened? Up to 500 characters.');
    if (action === 'report' && !reason?.trim()) return;
    wait(true);
    try {
      if (reason) {
        await chatAPI.post(t._id, 'report', { reason });
        show('Report saved.');
      } else {
        await chatAPI.post(t._id, 'decision', { action });
        retry();
      }
    } catch (err) { show(failure(err)); }
    finally { wait(false); }
  }
  return <section>
    <h2>{(incoming ? t.requester : t.recipient)?.name || 'Reader'}</h2>
    <Link to={'/books/' + t.book}>{t.title}</Link> · {t.reason}
    {t.intro && <p>Introduction · {t.intro}</p>}
    {t.status === 'accepted' ? <History thread={t} userId={userId}/> :
      <p>Chat request · {t.status}</p>}
    <div className="chat-controls">
      {incoming && t.status === 'pending' && <>
        <button disabled={busy} className="btn" onClick={() => act('accept')}>Accept chat</button>
        <button disabled={busy} onClick={() => act('decline')}>Decline</button>
      </>}
      {t.status !== 'blocked' && <button disabled={busy} onClick={() => act('block')}>Block reader</button>}
      <button disabled={busy} onClick={() => act('report')}>Report</button>
    </div>
    <p role="status">{notice}</p>
  </section>;
}

export default function Chat() {
  const { id } = useParams();
  const { user } = useAuth();
  const { threads, error, retry } = useInbox();
  const current = threads?.find(t => t._id === id);
  return <main className="wrap inbox">
    <h1>Messages</h1>
    {error && <button onClick={retry}>Could not refresh. Try again</button>}
    <div className="chat-grid">
      <aside>{threads?.map(t => {
        const incoming = t.recipient?._id === user.id;
        return <Link key={t._id} aria-current={id === t._id ? 'page' : undefined} to={'/chat/' + t._id}>
          <strong>{t.title}</strong>
          {(incoming ? t.requester : t.recipient)?.name} · {incoming && t.status === 'pending' ? 'New request' : t.status}
          {t.unread > 0 && <b>{t.unread} unread</b>}
        </Link>;
      })}</aside>
      {current ? <Thread key={id} thread={current} userId={user.id}/> :
        <p>{!threads ? (error ? 'Messages unavailable.' : 'Loading…') : id ? 'This conversation is unavailable.' : threads.length ? 'Select a chat or request.' : 'No conversations yet. Request a chat from a book listing.'}</p>}
    </div>
  </main>;
}
