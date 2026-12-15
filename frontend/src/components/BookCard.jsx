import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiHeart, FiMapPin, FiBook } from 'react-icons/fi';
import { useAuth } from '../hooks/useAuth';
import { API_URL } from '../services/api';

export const categories = ['Fiction', 'Non-fiction', 'Textbooks', 'Technology', 'Exam prep', 'Business', 'Children', 'Other'];
export const grades = ['New', 'Like New', 'Very Good', 'Good', 'Acceptable'];
export const modes = ['Sell or exchange', 'Sell only', 'Exchange only'];
export const photoURL = url => url?.startsWith('/books/') ? API_URL + url : url;
export const price = book => book.mode === 'Exchange only' ? 'Exchange only' : book.price ? '₹' + book.price.toLocaleString('en-IN') : 'Price pending';

export function Save({ id }) {
  const { user, saveBook } = useAuth();
  const navigate = useNavigate();
  const saved = user?.wishlist?.includes(id);
  async function toggle() {
    if (!user) return navigate('/login');
    try { await saveBook(id, !saved); } catch { alert('Unable to update saved books.'); }
  }
  return <button type="button" className="save" aria-label={saved ? 'Remove from saved' : 'Save book'} aria-pressed={!!saved} onClick={toggle}>
    <FiHeart fill={saved ? 'currentColor' : 'none'}/>
  </button>;
}

export default function BookCard({ book }) {
  return <article className="book-card">
    <Link to={'/books/' + book._id}>
      <div className="cover">{book.imageURL ? <img loading="lazy" src={photoURL(book.imageURL)} alt={book.title}/> : <FiBook/>}</div>
      <div className="card-copy">
        <div className="line"><b>{price(book)}</b><small>{book.condition}</small></div>
        <h3>{book.title}</h3>
        <p>{book.author}</p>
        <div className="line muted"><span><FiMapPin/> {book.city || book.ownerId?.address?.city}</span>{book.exchangeAvailable && <span>Swaps welcome</span>}</div>
      </div>
    </Link>
    <Save id={book._id}/>
  </article>;
}
