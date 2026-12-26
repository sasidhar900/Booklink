import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FiSearch, FiBookOpen } from 'react-icons/fi';
import { bookAPI } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import BookCard, { categories, grades } from '../components/BookCard';

export function Search() {
  const navigate = useNavigate();
  return <form className="finder" onSubmit={e => {
    e.preventDefault();
    navigate('/books?search=' + encodeURIComponent(e.currentTarget.search.value.trim()));
  }}>
    <FiSearch/><input name="search" aria-label="Search books" placeholder="Title, author or ISBN"/>
    <button className="btn">Search</button>
  </form>;
}

export function Results({ query, home, page, go }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [attempt, retry] = useState(0);
  const [error, setError] = useState(false);
  const saved = (query.includes('saved=true') || query.includes('matches=true')) ? user?.wishlist : null;
  useEffect(() => {
    let active = true;
    setData(null);
    setError(false);
    bookAPI.getAll(Object.fromEntries(new URLSearchParams(query)))
      .then(res => { if (active) setData(res.data); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [query, saved, attempt]);
  if (error) return <p role="alert">Couldn’t load books. Check your connection. <button className="underline" onClick={() => retry(n => n + 1)}>Try again</button></p>;
  if (!data) return <p role="status">Loading books…</p>;
  if (!data.books.length) return <section className="empty">
    <FiBookOpen/><h3>{home ? 'The shelf is ready for its first book' : saved ? 'No available saved books' : 'No books match these filters'}</h3>
    <Link className="btn outline" to={home ? '/add-book' : '/books'}>{home ? 'List a book' : 'Browse all books'}</Link>
  </section>;
  return <>
    {!home && <p className="muted mb-4">{data.total} {data.total === 1 ? 'book' : 'books'} available</p>}
    <div className="shelf">{data.books.map(book => <BookCard key={book._id} book={book}/>)}</div>
    {!home && data.pages > 1 && <div className="pager">
      <button className="btn outline" disabled={page <= 1} onClick={() => go(page - 1)}>Previous</button>
      {page} / {data.pages}
      <button className="btn" disabled={page >= data.pages} onClick={() => go(page + 1)}>Next</button>
    </div>}
  </>;
}

export default function BrowseBooks() {
  const [params, set] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const matches = params.get('matches') === 'true';
  const saved = params.get('saved') === 'true';
  const query = new URLSearchParams(params);
  query.set('skip', (page - 1) * 12);
  query.set('limit', 12);
  function apply(event) {
    event.preventDefault();
    const next = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) if (value.trim()) next.set(key, value.trim());
    if (matches) next.set('matches', 'true');
    if (saved) next.set('saved', 'true');
    set(next);
  }
  return <main className="wrap market">
    <h1 className="heading">{matches ? 'Exchange matches' : saved ? 'Saved books' : 'Browse books'}</h1>
    {saved && <Link className="back mt-4" to="/books?matches=true">Show mutual exchange matches →</Link>}
    {matches && <p className="mt-4">These are saved books whose owners have also saved one of your available exchange listings.</p>}
    <form key={params.toString()} onSubmit={apply} className="filters panel">
      <input className="wide" name="search" aria-label="Search" placeholder="Title, author or ISBN" defaultValue={params.get('search') || ''}/>
      <input name="city" aria-label="City" placeholder="City" defaultValue={params.get('city') || ''}/>
      {Object.entries({ category: categories, condition: grades }).map(([name, options]) =>
        <select key={name} aria-label={name} name={name} defaultValue={params.get(name) || ''}>
          <option value="">{name === 'category' ? 'All categories' : 'Any condition'}</option>
          {options.map(value => <option key={value}>{value}</option>)}
        </select>)}
      {['minPrice', 'maxPrice'].map((name, i) => <input key={name} type="number" min="0" name={name} aria-label={name} placeholder={i ? 'Max ₹' : 'Min ₹'} defaultValue={params.get(name) || ''}/>)}
      <select name="sort" aria-label="Sort" defaultValue={params.get('sort') || ''}>
        <option value="">Newest first</option><option value="low">Price ↑</option><option value="high">Price ↓</option>
      </select>
      <label><input name="exchange" type="checkbox" value="true" defaultChecked={params.get('exchange') === 'true'}/> Exchange</label>
      <button className="btn"><FiSearch/> Search</button>
      <Link to="/books">Clear filters</Link>
    </form>
    <Results query={query.toString()} page={page} go={n => { params.set('page', n); set(params); window.scrollTo(0, 0); }}/>
  </main>;
}
