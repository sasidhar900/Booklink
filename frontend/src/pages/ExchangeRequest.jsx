import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { bookAPI, exchangeAPI, transactionAPI } from '../services/api';
import { photoURL, price } from '../components/BookCard';

export function MoneyFields({ swap, requester, value, change, allowCash = true }) {
  if (swap && !allowCash) return <p>Book-for-book exchange only.</p>;
  return <div className="fields">
    <label>{swap ? 'Cash adjustment (₹)' : 'Purchase amount (₹)'}
      <input type="number" required min={swap ? 0 : 0.01} max="10000000" step="0.01" value={value.amount}
        onChange={e => change({ ...value, amount: e.target.value })}/>
    </label>
    {swap && Number(value.amount) > 0 && <label>Who pays the difference?
      <select value={value.payer} onChange={e => change({ ...value, payer: e.target.value })}>
        <option value="requester">{requester ? 'I pay' : 'The requester pays'}</option>
        <option value="seller">{requester ? 'The owner pays' : 'I pay'}</option>
      </select>
    </label>}
  </div>;
}

export default function ExchangeRequest() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const offer = params.get('offer');
  const swap = !params.has('buy');
  const { user } = useAuth();
  const navigate = useNavigate();
  const [target, setTarget] = useState();
  const [books, setBooks] = useState([]);
  const [selected, choose] = useState('');
  const [money, change] = useState({ amount: 0, payer: 'requester' });
  const [error, warn] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setTarget(null);
    warn('');
    Promise.all([bookAPI.getById(id), swap ? bookAPI.getUserBooks(user.id) : null])
      .then(([{ data }, mine]) => {
        if (!active) return;
        if (data.ownerId?._id === user.id || !data.forSale || !data.isActive ||
            (swap ? !data.exchangeAvailable : data.mode === 'Exchange only')) {
          return warn('This offer type is unavailable for this listing.');
        }
        setTarget(data);
        change({ amount: swap ? 0 : data.price, payer: 'requester' });
        const eligible = (mine?.data.books || []).filter(b => b.isActive && b.forSale && b.exchangeAvailable && b.practice === data.practice);
        setBooks(eligible);
        choose(eligible.some(b => b._id === offer) ? offer : '');
      }).catch(() => { if (active) warn('Could not load the listing.'); });
    return () => { active = false; };
  }, [id, user.id, swap, offer]);

  async function submit(event) {
    event.preventDefault();
    const message = new FormData(event.currentTarget).get('message');
    setBusy(true);
    try {
      if (swap) await exchangeAPI.create({
        targetBookId: id, offeredBookId: selected, extraAmount: Number(money.amount), payer: money.payer, message
      });
      else await transactionAPI.checkout(id, { amount: Number(money.amount), message });
      navigate('/dashboard?view=sent');
    } catch (err) { warn(err.response?.data?.error || 'Could not submit. Check your dashboard before retrying.'); }
    finally { setBusy(false); }
  }
  if (!target) return <main className="wrap py-12">{error ? <div role="alert" className="empty">
    <p>{error}</p><Link to="/books" className="btn">Browse available books</Link>
  </div> : <p role="status">Loading listing…</p>}</main>;
  return <main className="wrap market trade-form">
    <Link className="back" to={'/books/' + id}>← Back to listing</Link>
    <h1 className="heading">{swap ? 'Offer an exchange' : 'Request to buy'}</h1>
    <form className="panel trade" onSubmit={submit}>
      <div className="trade-title">
        {target.imageURL && <img src={photoURL(target.imageURL)} alt=""/>}
        <div><h2>{target.title}</h2><p>{target.ownerId?.name} · {target.city} · {price(target)}</p></div>
      </div>
      {swap && (books.length ? <label>Your book
        <select required value={selected} onChange={e => choose(e.target.value)}>
          <option value="">Select an available book</option>
          {books.map(b => <option key={b._id} value={b._id}>{b.title} · {b.condition}</option>)}
        </select>
      </label> : <p>You need a published book available for exchange. <Link to="/add-book">List a book</Link></p>)}
      {swap || target.negotiable ? <MoneyFields swap={swap} requester value={money} change={change} allowCash={target.acceptCash}/>
        : <p>The seller has set a fixed price of {price(target)}.</p>}
      <label>Message (optional)<textarea name="message" rows={3} maxLength={500} placeholder="Suggest a convenient pickup time or ask about the book."/></label>
      <p className="muted">The {swap ? 'books stay' : 'book stays'} available until the offer is accepted. Settle any payment in person at pickup.</p>
      {error && <p role="alert" className="danger">{error}</p>}
      <button className="btn" disabled={busy || (swap && !selected)}>{busy ? 'Sending…' : 'Send request'}</button>
    </form>
  </main>;
}
