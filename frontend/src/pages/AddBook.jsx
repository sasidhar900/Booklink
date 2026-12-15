import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FiCamera, FiArrowLeft, FiArrowRight, FiTrash2 } from 'react-icons/fi';
import { bookAPI } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { categories, grades, modes, photoURL } from '../components/BookCard';
import { Listing } from './BookDetails';

const defects = ['Highlighting', 'Handwritten notes', 'Torn pages', 'Water damage', 'Damaged binding', 'Damaged cover', 'Missing supplements'];
const initial = { title: '', author: '', category: '', condition: 'Good', defects: [], language: 'English',
  mode: modes[0], acceptCash: true, alternatives: true, binding: 'Paperback' };

export default function AddBook() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [book, set] = useState({ ...initial, city: user.city });
  const [photos, arrange] = useState([]);
  const [error, warn] = useState('');
  const [hint, inform] = useState('');
  const [busy, work] = useState(false);
  const [preview, show] = useState(false);
  const urls = useRef(new Set());
  useEffect(() => {
    const objects = urls.current;
    return () => objects.forEach(url => URL.revokeObjectURL(url));
  }, []);
  useEffect(() => {
    if (!id) return;
    bookAPI.getById(id).then(({ data }) => {
      if (data.ownerId?._id !== user.id || !data.forSale) throw Error();
      set({ ...initial, ...data });
      arrange(data.photos || []);
    }).catch(() => warn('This listing cannot be edited.'));
  }, [id, user.id]);

  const change = (key, value) => set(current => ({ ...current, [key]: value }));
  const field = (key, label, type = 'text') => {
    const props = { value: book[key] ?? '', onChange: e => change(key, e.target.value), name: key };
    return <label>{label}
      {Array.isArray(type) ? <select {...props}><option value="" disabled>Choose…</option>{type.map(v => <option key={v}>{v}</option>)}</select>
        : type === 'textarea' ? <textarea {...props} rows={3} maxLength={key === 'description' ? 4000 : 1000}/>
        : <input {...props} type={type} min="0" maxLength={180}/>}
    </label>;
  };
  const flag = (key, text) => <label><input type="checkbox" checked={!!book[key]} onChange={e => change(key, e.target.checked)}/> {text}</label>;

  async function autofill() {
    const isbn = (book.isbn || '').replace(/[-\s]/g, '');
    if (!/^(\d{9}[\dX]|\d{13})$/i.test(isbn)) return inform('Enter a 10 or 13 character ISBN.');
    inform('Looking up ISBN…');
    try {
      const { data } = await bookAPI.metadata(isbn.toUpperCase());
      set(current => {
        if (current.isbn !== book.isbn) return current;
        const next = { ...current };
        for (const key of ['title', 'author', 'year', 'publisher', 'description']) {
          if (!next[key] && data[key]) next[key] = data[key];
        }
        return next;
      });
      inform('Check the details from ' + data.source + ' before publishing.');
    } catch { inform('Lookup unavailable. Enter the book details manually.'); }
  }

  function add(event) {
    const chosen = Array.from(event.target.files);
    event.target.value = '';
    if (chosen.length + photos.length > 6 || chosen.some(f => !['image/jpeg','image/webp','image/png'].includes(f.type) || f.size > 6 * 1024 ** 2)) {
      return warn('Use up to six JPEG, PNG or WebP photos of at most 6 MB each.');
    }
    warn('');
    arrange([...photos, ...chosen.map(file => {
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      return { file, url };
    })]);
  }
  function move(i, by) {
    const next = photos.slice();
    const [item] = next.splice(i, 1);
    if (by) next.splice(i + by, 0, item);
    else if (item.file) URL.revokeObjectURL(item.url);
    arrange(next);
  }
  async function save(status) {
    work(true);
    warn('');
    try {
      const form = new FormData();
      let count = 0;
      const order = photos.map(item => {
        if (!item.file) return item.key;
        form.append('photos', item.file);
        return count++;
      });
      const { photos: previous, ownerId, ...fields } = book;
      form.append('listing', JSON.stringify({ ...fields, order, status }));
      const { data } = await (id ? bookAPI.update(id, form) : bookAPI.create(form));
      navigate('/books/' + data.book._id);
    } catch (err) { warn(err.response?.data?.error || 'Could not save. Check the listing and try again.'); }
    finally { work(false); }
  }
  if (id && book._id !== id) return <p className="wrap py-12">{error || 'Loading your listing…'}</p>;
  return <main className="wrap market editor">
    <div className="line"><h1 className="heading">{preview ? 'Listing preview' : id ? 'Edit listing' : 'List a book'}</h1>
      <button className="btn outline" onClick={() => { show(!preview); window.scrollTo(0,0); }}>{preview ? 'Back to edit' : 'Preview'}</button>
    </div>
    {preview ? <Listing book={{ ...book, _id: undefined, photos, imageURL: '', ownerId: user }}/> : <>
      <section className="panel">
        <h2>Book details</h2>
        <div className="actions">{field('isbn','ISBN (optional)')}<button className="btn outline" onClick={autofill}>Autofill from ISBN</button></div>
        <p role="status">{hint}</p>
        <div className="fields">{field('title','Title *')}{field('author','Author *')}{field('category','Category *',categories)}
          {field('binding','Binding',['Paperback','Hardcover','Spiral','Other'])}{field('edition','Edition')}{field('publisher','Publisher')}
          {field('year','Publication year','number')}{field('language','Language')}</div>
        {field('description','Description','textarea')}
      </section>
      <section className="panel">
        <h2>Condition & photos</h2>
        <p>Only list complete copies with all content pages present.</p>
        {field('condition','Condition *',grades)}
        <div className="checks">{defects.map(d => <label key={d}>
          <input type="checkbox" checked={book.defects.includes(d)} onChange={e => change('defects', e.target.checked ? [...book.defects, d] : book.defects.filter(v => v !== d))}/> {d}
        </label>)}</div>
        {!!book.defects.length && field('damageNotes','Describe the damage *','textarea')}
        <p>Upload the front cover first, then an interior page{book.defects.length ? ', then a close-up of the damage' : ''}. Up to six JPEG, PNG or WebP files, 6 MB each.</p>
        <div className="photo-grid">{photos.map((p, i) => <div key={p.url}>
          <img src={photoURL(p.url)} alt={'Photo ' + (i + 1)}/>
          <small>{['Front cover','Interior',book.defects.length ? 'Damage' : 'Extra'][i] || 'Extra'}</small>
          <div className="line">
            <button disabled={!i} aria-label="Move left" onClick={() => move(i,-1)}><FiArrowLeft/></button>
            <button aria-label="Remove photo" onClick={() => move(i,0)}><FiTrash2/></button>
            <button disabled={i === photos.length - 1} aria-label="Move right" onClick={() => move(i,1)}><FiArrowRight/></button>
          </div>
        </div>)}</div>
        <label className="upload"><FiCamera/> Add photos<input multiple type="file" accept="image/png,image/jpeg,image/webp" onChange={add}/></label>
      </section>
      <section className="panel">
        <h2>Price & exchange</h2>
        <div className="fields">{field('mode','Listing preference',modes)}
          {book.mode !== 'Exchange only' && field('price','Selling price (₹) *','number')}
          {field('originalPrice','Original price (₹)','number')}
          {book.mode !== 'Sell only' && field('preferred','Books you would like in return')}</div>
        <div className="checks">
          {book.mode !== 'Exchange only' && flag('negotiable','Negotiable price')}
          {book.mode !== 'Sell only' && <>{flag('acceptCash','Accept extra money')}{flag('alternatives','Open to alternatives')}</>}
        </div>
      </section>
      <section className="panel">
        <h2>Local pickup</h2>
        <p>These details are public. Leave out phone numbers and street addresses.</p>
        <div className="fields">{field('city','City *')}{field('locality','Neighbourhood')}{field('college','College')}</div>
      </section>
    </>}
    <div className="editor-bar">
      {error && <p role="alert" className="danger">{error}</p>}
      <div className="actions">
        {(!id || book.status === 'Draft') && <button disabled={busy} className="btn outline" onClick={() => save('Draft')}>Save draft</button>}
        {book.status === 'Paused' && <button disabled={busy} className="btn outline" onClick={() => save('Paused')}>Save paused</button>}
        <button disabled={busy} className="btn" onClick={() => save('Published')}>{busy ? 'Saving…' : id && book.status === 'Published' ? 'Save changes' : 'Publish listing'}</button>
      </div>
    </div>
  </main>;
}
