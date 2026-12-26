import React from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight, FiRepeat, FiMapPin, FiCamera } from 'react-icons/fi';
import hero from '../exchange.webp';
import { Search, Results } from './BrowseBooks';
import { categories } from '../components/BookCard';

export default function Home() {
  return <main className="wrap market">
    <section className="hero">
      <div>
        <span className="kicker">The neighbourhood bookshelf</span>
        <h1>Good books<br/>deserve <em>another<br/>reader.</em></h1>
        <p>Buy, sell and swap pre-loved books with readers near you.</p>
        <Search/>
      </div>
      <img src={hero} alt="Two readers passing a green book between them"/>
    </section>
    <div className="benefits"><span><FiCamera/> {import.meta.env.MODE === 'demo' ? 'Illustrated demo covers' : 'Real book photos'}</span><span><FiRepeat/> Book swaps with optional cash</span><span><FiMapPin/> Local pickup</span></div>
    <div className="line section-title"><h2>Recently listed</h2><Link to="/books">Browse all <FiArrowRight/></Link></div>
    <div className="chips">{categories.map(c => <Link key={c} to={'/books?category=' + encodeURIComponent(c)}>{c}</Link>)}</div>
    <Results query="limit=4" home/>
  </main>;
}
