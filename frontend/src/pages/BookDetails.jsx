import { SellerReviews, ReportListing } from '../components/ReaderTools';
import { RequestChat } from './Chat';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FiMapPin, FiArrowLeft } from 'react-icons/fi';
import { useAuth } from '../hooks/useAuth';
import { bookAPI } from '../services/api';
import { SampleCover, Save, photoURL, price } from '../components/BookCard';

export function Listing({ book, children }) {
  const [active, select] = useState(0);
  const photos = book.photos?.length ? book.photos.map(p => photoURL(p.url)) : [photoURL(book.imageURL)].filter(Boolean);
  const seller = book.ownerId;
  return <section className="detail">
    <div>
      <div className="gallery">{book.sample || (book.practice && !photos.length) ? <SampleCover book={book}/> : photos.length ? <img alt={book.title || 'Listing'} src={photos[active] || photos[0]}/> : 'Add photos to preview your book'}</div>
      <div className="thumbs">{photos.map((src, i) => <button type="button" aria-pressed={active === i} key={src} onClick={() => select(i)}>
        <img src={src} alt={'View photo ' + (i + 1)}/>
      </button>)}</div>
    </div>
    <div className="summary">
      <div className="line"><span className="kicker">{book.category} · {book.condition}</span>{!book.sample && book._id && <Save id={book._id}/>}</div>
      <h1 className="heading">{book.title || 'Untitled'}</h1>
      <p>{book.author}</p>
      <h3>{price(book)} {book.originalPrice > 0 && <del>₹{book.originalPrice}</del>}</h3>
      <p>{book.mode}{book.negotiable && book.price > 0 ? ' · Negotiable' : ''}</p>
      <p><FiMapPin/> Local pickup · {[book.locality, book.city, book.college].filter(Boolean).join(', ')}</p>
      {book.practice && <b>Private practice book · Simulated handoff only</b>}
      {children}
      <hr/>
      <p className="whitespace-pre-line">{book.description}</p>
      <p>{[book.binding, book.language, book.edition, book.publisher, book.year, book.isbn && 'ISBN ' + book.isbn].filter(Boolean).join(' · ')}</p>
      {!!book.defects?.length && <aside><b>{book.defects.join(', ')}</b><p>{book.damageNotes}</p></aside>}
      {book.mode !== 'Sell only' && <aside><b>Exchange preferences</b><p>{book.preferred || 'Ask about a swap'}</p>
        <p>{book.acceptCash ? 'Cash adjustments welcome' : 'Books only'}{book.alternatives && ' · Open to alternatives'}</p></aside>}
      {seller?.name && <p>Listed by <b>{seller.name}</b> · {seller.totalReviews ? '★ ' + Number(seller.rating).toFixed(1) + ' (' + seller.totalReviews + ')' : 'No reviews yet'}</p>}
      {seller?.totalReviews > 0 && <SellerReviews key={seller._id} seller={seller._id}/>}
    </div>
  </section>;
}

export default function BookDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [attempt, retry] = useState(0);
  const [book, update] = useState();
  const [message, show] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    update(null);
    show('');
    bookAPI.getById(id).then(res => { if (current) update(res.data); })
      .catch(err => { if (current) show(err.response?.status === 404 ? 'This listing is unavailable.' : 'Could not load this book. Check your connection.'); });
    return () => { current = false; };
  }, [id, attempt]);
  async function act(action) {
    if (action === 'Delete' && !window.confirm('Delete this listing and its photos?')) return;
    setBusy(true);
    try {
      if (action === 'Delete') { await bookAPI.delete(id); navigate('/dashboard'); }
      else {
        await bookAPI.update(id, { status: action });
        update({ ...book, status: action });
        show('');
      }
    } catch (err) { show(err.response?.data?.error || 'Unable to complete the request.'); }
    finally { setBusy(false); }
  }
  const owner = user && user.id === book?.ownerId?._id;
  return <main className="wrap market">
    <Link to="/books" className="back"><FiArrowLeft/> Browse books</Link>
    {!book ? message ? <div className="empty" role="alert"><p>{message}</p><button className="btn outline" onClick={() => retry(n => n + 1)}>Try again</button></div> : <p role="status">Loading listing…</p> : <Listing book={book}>
      <div className="actions">
        {book.sample ? <strong>Sample listing · For browsing only</strong> : owner ? <>
          <b>{book.status}</b>
          {book.forSale && <>
            <Link className="btn" to={'/books/' + id + '/edit'}>Edit listing</Link>
            {book.status !== 'Draft' && <button disabled={busy} className="btn outline" onClick={() => act(book.status === 'Published' ? 'Paused' : 'Published')}>{book.status === 'Published' ? 'Pause' : 'Resume'}</button>}
            <button disabled={busy} className="danger" onClick={() => act('Delete')}>Delete</button>
          </>}
        </> : !user?.accountVerified ? <Link className="btn" to={user ? '/settings' : '/login'}>{user ? 'Verify your email' : 'Sign in to make an offer'}</Link> : <>
          {book.mode !== 'Exchange only' && <Link className="btn" to={'/exchange/' + id + '?buy=1'}>Request to buy</Link>}
          {book.exchangeAvailable && <Link className="btn outline" to={'/exchange/' + id}>Offer exchange</Link>}
          <RequestChat key={id} book={id}/>
          <ReportListing key={"report" + id} id={id}/>
        </>}
      </div>
      <p role="status">{message}</p>
    </Listing>}
  </main>;
}
