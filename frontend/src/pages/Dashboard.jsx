import { Reviews, LibraryItem } from '../components/ReaderTools';
import { useInbox } from '../hooks/useSocket';
import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiRefreshCw } from 'react-icons/fi';
import { useAuth } from '../hooks/useAuth';
import api, { bookAPI, exchangeAPI, transactionAPI, reviewAPI } from '../services/api';
import { photoURL, price } from '../components/BookCard';
import { MoneyFields } from './ExchangeRequest';

const tabs = { received: 'Incoming', sent: 'Sent', deals: 'Handoffs', listings: 'My listings', wishlist: 'Wishlist', matches: 'Exchange matches', reviews: 'Reviews' };
const idOf = item => item?._id || item;
const date = value => new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
function terms(amount, payerId, me) {
  if (!amount) return 'Book swap · no cash';
  return (payerId === me ? 'You pay ₹' : 'You receive ₹') + amount.toLocaleString('en-IN');
}

function OfferCard({ item, me, run }) {
  const buyer = me === idOf(item.requesterId);
  const turn = item.history.at(-1)?.actor !== me;
  const [editing, edit] = useState(false);
  const [money, change] = useState({ amount: item.extraAmount, payer: item.payerId === idOf(item.sellerId) ? 'seller' : 'requester' });
  const swap = !!item.offeredTitle;
  const text = terms(item.extraAmount, item.payerId, me);
  const canCounter = swap ? item.targetBookId?.acceptCash : item.targetBookId?.negotiable;
  const respond = action => {
    if (action === 'accept' && !window.confirm('Reserve ' + item.targetTitle + (swap ? ' and ' + item.offeredTitle : '') + '? ' + text)) return;
    run(() => exchangeAPI.respond(item._id, action, {
      revision: item.revision, extraAmount: Number(money.amount), payer: money.payer
    }), action === 'accept' ? 'deals' : null);
  };
  return <article className="panel trade">
    <div className="line">
      <span className="kicker">{buyer ? 'To ' + (item.sellerId?.name || 'Seller') : 'From ' + (item.requesterId?.name || 'Reader')}</span>
      <span className="trade-state">{item.active ? turn ? 'Your turn' : 'Awaiting reply' : item.status}</span>
    </div>
    <h3>{item.targetBookId?.status === 'Published' ? <Link to={'/books/' + item.targetBookId._id}>{item.targetTitle}</Link> : item.targetTitle}</h3>
    {swap && <p>In exchange for {item.offeredBookId?.status === 'Published'
      ? <Link to={'/books/' + item.offeredBookId._id}>{item.offeredTitle} · {item.offeredBookId.condition} →</Link>
      : item.offeredTitle}</p>}
    <strong>{text}</strong>
    {item.message && <p className="muted">“{item.message}”</p>}
    <details>
      <summary>Offer history ({item.history.length})</summary>
      {item.history.map((entry, i) => <p key={i}>{entry.actor === me ? 'You' : 'Other reader'} · {terms(entry.amount, entry.payerId, me)} · {date(entry.at)}</p>)}
    </details>
    {item.active && <div className="actions">
      {turn && <>
        <button className="btn" onClick={() => respond('accept')}>Accept</button>
        {canCounter && <button className="btn outline" onClick={() => edit(!editing)}>Counteroffer</button>}
        <button className="danger" onClick={() => respond('decline')}>Decline</button>
      </>}
      {buyer && !turn && <button className="danger" onClick={() => respond('withdraw')}>Withdraw request</button>}
    </div>}
    {editing && turn && item.active && <form onSubmit={e => { e.preventDefault(); respond('counter'); }}>
      <MoneyFields swap={swap} requester={buyer} value={money} change={change}/>
      <button className="btn mt-3">Send counteroffer</button>
    </form>}
  </article>;
}

function Handoff({ deal, me, run }) {
  const [reviewed, mark] = useState(false);
  const confirmed = deal.confirmations?.includes(me);
  const other = idOf(deal.buyerId) === me ? deal.sellerId : deal.buyerId;
  function act(action) {
    const message = action === 'confirm' ? 'Have you exchanged the books and settled any payment in person? This confirmation cannot be undone.' : 'Cancel this reservation and make the books available again?';
    if (window.confirm(message)) run(() => transactionAPI.handoff(deal._id, action));
  }
  return <article className="panel trade">
    <div className="line"><span className="kicker">With {other?.name || 'Reader'}</span><span className="trade-state">{deal.deliveryStatus}</span></div>
    <h3>{deal.targetTitle || deal.bookId?.title || 'Past transaction'}{deal.offeredTitle && ' ⇄ ' + deal.offeredTitle}</h3>
    <strong>{terms(deal.amount, deal.payerId, me)}</strong>
    {deal.deliveryStatus === 'reserved' && <>
      <p>Local pickup by {date(deal.expiresAt)} · {deal.confirmations?.length}/2 confirmed</p>
      <p>{confirmed ? 'Waiting for the other reader to confirm.' : 'Confirm only after handoff and any offline payment.'}</p>
      <div className="actions">
        {!confirmed && <button className="btn" onClick={() => act('confirm')}>Confirm handoff</button>}
        {!deal.confirmations.length && <button className="danger" onClick={() => act('cancel')}>Cancel reservation</button>}
      </div>
    </>}
    {deal.deliveryStatus === 'disputed' && <p>Only one participant confirmed before the deadline. The books remain reserved pending manual review.</p>}
    {deal.deliveryStatus === 'complete' && (reviewed || deal.reviewed ? <p>Review submitted.</p> :
      <form className="actions" onSubmit={e => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        run(async () => {
          await reviewAPI.create({ transactionId: deal._id, rating: Number(data.get('rating')), comment: data.get('comment') });
          mark(true);
        });
      }}>
        <label>Rating<select name="rating" required defaultValue=""><option value="">Choose</option>{[5,4,3,2,1].map(n => <option key={n} value={n}>{n}/5</option>)}</select></label>
        <label>Comment<input name="comment" maxLength={500}/></label>
        <button className="btn outline">Leave review</button>
      </form>)}
  </article>;
}

export default function Dashboard() {
  const { user, saveBook } = useAuth();
  const { threads } = useInbox();
  const notifications = threads?.reduce((n, t) => n + t.unread + Number(t.status === 'pending' && t.recipient?._id === user.id), 0);
  const [status, filter] = useState('All');
  const [params, setParams] = useSearchParams();
  const view = Object.hasOwn(tabs, params.get('view')) ? params.get('view') : 'received';
  const [data, setData] = useState(null);
  const [error, warn] = useState('');
  const [busy, working] = useState(false);
  const [tick, refresh] = useState(0);
  const reload = () => refresh(t => t + 1);

  useEffect(() => {
    let live = true;
    async function read() {
      try {
        const [books, offers, deals, library, reviews] = await Promise.all([bookAPI.getUserBooks(user.id), exchangeAPI.getAll(), transactionAPI.getAll(), bookAPI.library(), reviewAPI.getByUser(user.id)]);
        if (!live) return;
        setData({
          ...library.data, reviews: reviews.data,
          listings: books.data.books,
          received: offers.data.filter(item => idOf(item.sellerId) === user.id),
          sent: offers.data.filter(item => idOf(item.requesterId) === user.id),
          deals: deals.data
        });
      } catch { if (live) warn('Unable to refresh. Check your connection and retry.'); }
    }
    read();
    const timer = setInterval(() => { if (!document.hidden) read(); }, 20000);
    return () => { live = false; clearInterval(timer); };
  }, [user.id, tick]);

  async function run(action, next) {
    working(true);
    warn('');
    try {
      await action();
      if (next) setParams({ view: next });
    } catch (err) {
      warn(err.response?.data?.error || 'Could not complete this action. Check the latest status.');
    } finally { working(false); reload(); }
  }
  const rows = view === 'listings' && status !== 'All' ? data?.listings.filter(b => b.status === status) : data?.[view];
  return <main className="market wrap dashboard">
    <div className="line"><h1 className="heading">Dashboard</h1><Link to="/settings">Edit profile</Link></div>
    {user.canPractice && <section className="panel trade">
      <h3>Practice with Ravi</h3>
      <p>Use two tabs to negotiate, chat and confirm a handoff. Practice books and reviews stay private.</p>
      {user.hasDemo ? <a className="btn outline" href="/practice-reader" target="_blank" rel="noopener noreferrer">Open Ravi in another tab ↗</a>
        : <><p>Add five practice books per reader, two incoming offers, a wishlist match and two chats.</p>
          <button className="btn" disabled={busy} onClick={() => run(async () => {
            await api.post('/auth/practice');
            location.reload();
          })}>Create demo reader</button></>}
    </section>}
    <div className="actions mt-4">
      {user.accountVerified && <Link className="underline" to="/chat">Chat requests and messages{notifications ? ' (' + notifications + ')' : ''}</Link>}
      {user.role === 'admin' && <Link className="underline" to="/admin">Manage reports</Link>}
    </div>
    <div className="chips mt-6">
      {Object.entries(tabs).map(([key, title]) => <Link key={key} to={'?view=' + key} aria-current={view === key ? 'page' : undefined}>
        {title} {data && '(' + data[key].length + ')'}
      </Link>)}
      <button aria-label="Refresh dashboard" onClick={() => { warn(''); reload(); }}><FiRefreshCw/></button>
    </div>
    {error && <p role="alert" className="danger">{error}</p>}
    {!data ? !error && <p>Loading dashboard…</p> : <fieldset disabled={busy}>
      {view === 'listings' && <label>Listing status <select className="p-2 rounded" value={status} onChange={e => filter(e.target.value)}>
        {['All', 'Draft', 'Published', 'Paused', 'Reserved', 'Completed'].map(s => <option key={s} value={s}>{s}</option>)}
      </select></label>}
      {view === 'matches' && <p>Save books you want to swap. When their owners save yours too, pairs appear here. Same-city swaps come first, then the closest prices.</p>}
      {view === 'wishlist' && <Link className="underline" to="/books?saved=true">Search saved books</Link>}
      {!rows.length && <div className="empty"><h3>{view === 'listings' ? 'No listings in this view' : 'No ' + tabs[view].toLowerCase() + ' yet'}</h3><Link className="btn" to={view === 'listings' ? '/add-book' : '/books'}>{view === 'listings' ? 'List a book' : 'Browse books'}</Link></div>}
      {view === 'reviews' && rows.length > 0 && <Reviews rows={rows}/>}
      {view !== 'reviews' && rows.map(item => view === 'wishlist' || view === 'matches' ?
        <LibraryItem key={item._id} item={item} remove={id => run(() => saveBook(id, false))}/> : view === 'listings' ?
        <article key={item._id} className="panel trade-title">
          {item.imageURL && <img src={photoURL(item.imageURL)} alt=""/>}
          <div><h3><Link to={'/books/' + item._id}>{item.title}</Link></h3><p>{price(item)} · {item.status}</p></div>
          {item.forSale && <Link className="btn outline ml-auto" to={'/books/' + item._id + '/edit'}>Edit</Link>}
        </article> : view === 'deals' ? <Handoff key={item._id} deal={item} me={user.id} run={run}/> :
        <OfferCard key={item._id + ':' + item.revision} item={item} me={user.id} run={run}/>)}
    </fieldset>}
  </main>;
}
