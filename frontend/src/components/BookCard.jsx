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

export function SampleCover({ book }) {
  const colors = ['#184c49', '#84351e', '#315379', '#654061', '#245764', '#70441f', '#394629', '#803842'];
  const color = colors[parseInt(book._id.slice(-1), 16) % colors.length];
  return <svg role="img" aria-label={book.title + ' sample cover'} viewBox="0 0 300 420" style={{ height: '100%', maxWidth: '100%' }}>
    <rect width="300" height="420" fill={color}/>
    <path d="M14 0V420" stroke="#ffffff33" strokeWidth="3"/>
    <circle cx="185" cy="260" r="84" fill="#f5bf70"/>
    <path d="M0 330L110 210L210 325L300 250V420H0Z" fill="#f8eacf"/>
    <path d="M0 315L120 365L300 290V420H0Z" fill={color}/>
    <g fill="#fff8e9" x="28"><text x="28" y="35" fontSize="12" letterSpacing="2">{book.category.toUpperCase()}</text>
      {book.title.split(' ').map((word,i) => <text key={i} x="28" y={85+i*37} fontFamily="Georgia,serif" fontSize="34">{word}</text>)}
      <text x="28" y="397" fontSize="15">{book.author} · SAMPLE</text></g>
  </svg>;
}

export default function BookCard({ book }) {
  return <article className="book-card">
    <Link to={'/books/' + book._id}>
      <div className="cover">{book.sample || (book.practice && !book.imageURL) ? <SampleCover book={book}/> : book.imageURL ? <img loading="lazy" src={photoURL(book.imageURL)} alt={book.title}/> : <FiBook/>}</div>
      <div className="card-copy">
        <div className="line"><b>{price(book)}</b><small>{book.sample ? 'Sample' : book.practice ? 'Practice' : book.condition}</small></div>
        <h3>{book.title}</h3>
        <p>{book.author}</p>
        <div className="line muted"><span><FiMapPin/> {book.city || book.ownerId?.address?.city}</span>{book.exchangeAvailable && <span>Swaps welcome</span>}</div>
      </div>
    </Link>
    {!book.sample && <Save id={book._id}/>}
  </article>;
}
