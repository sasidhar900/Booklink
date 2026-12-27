import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { bookAPI, reviewAPI } from '../services/api';
import { photoURL, price } from './BookCard';

export function Reviews({ rows }) {
  if (!rows.length) return <p>No reviews yet.</p>;
  const average = rows.reduce((sum, r) => sum + r.rating, 0) / rows.length;
  return <section>
    {!rows.some(r => r.practice) && <strong>★ {average.toFixed(1)} / 5 · {rows.length} verified {rows.length === 1 ? 'review' : 'reviews'}</strong>}
    {rows.map(row => <article key={row._id} className="panel break-words">
      <b>{row.practice && "Practice · "}{row.reviewerId?.name || 'Former reader'} · {row.rating}/5</b>
      <small className="block muted">{new Date(row.createdAt).toLocaleDateString()}</small>
      <p>{row.comment}</p>
    </article>)}
  </section>;
}

export function SellerReviews({ seller }) {
  const [rows, set] = useState();
  const [error, fail] = useState(false);
  async function load(e) {
    if (!e.currentTarget.open || rows) return;
    fail(false);
    try { set((await reviewAPI.getByUser(seller)).data); }
    catch { fail(true); }
  }
  return <details onToggle={load}>
    <summary className="cursor-pointer underline">Read reviews</summary>
    {rows ? <Reviews rows={rows}/> : error ? 'Reopen to retry.' : 'Loading…'}
  </details>;
}

export function ReportListing({ id }) {
  const [message, show] = useState('');
  const [busy, wait] = useState(false);
  async function report(e) {
    e.preventDefault();
    const form = e.currentTarget;
    wait(true);
    try {
      await bookAPI.report(id, form.elements.reason.value);
      form.reset();
      show('Report sent for review.');
    } catch { show('Unable to send. Check the reason and try again later.'); }
    finally { wait(false); }
  }
  return <details className="w-full">
    <summary className="danger cursor-pointer">Report listing</summary>
    <form className="panel" onSubmit={report}>
      <label>What is wrong with this listing?<textarea name="reason" required maxLength={500}/></label>
      <button className="btn" disabled={busy}>Submit report</button>
      <p role="status">{message}</p>
    </form>
  </details>;
}

function Cover({ book }) {
  return <div className="trade-title">
    {book.imageURL && <img alt="" src={photoURL(book.imageURL)}/>}
    <div><h3><Link to={'/books/' + book._id}>{book.title}</Link></h3>
      <p>{book.condition} · {price(book)} · {book.city}</p></div>
  </div>;
}

export function LibraryItem({ item, remove }) {
  if (item.wanted) return <article className="panel trade">
    <span className="kicker">Mutual interest · {item.name}</span>
    <div className="grid gap-4 sm:grid-cols-2">
      <div><b>You saved</b><Cover book={item.wanted}/></div>
      <div><b>They saved</b><Cover book={item.offered}/></div>
    </div>
    <div className="actions">
      <Link className="btn" to={'/exchange/' + item.wanted._id + '?offer=' + item.offered._id}>Offer this swap</Link>
      <small>{item.sameCity ? 'Same city' : 'Different cities'}{item.difference !== null && ' · ₹' + Number(item.difference.toFixed(2)) + ' price difference'}</small>
    </div>
  </article>;
  return <article className="panel actions">
    {item.unavailable ? <p>Listing unavailable</p> : <Cover book={item}/>}
    <button className="ml-auto danger" onClick={() => remove(item._id)}>Remove from wishlist</button>
  </article>;
}
