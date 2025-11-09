import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { bookAPI } from '../services/api';

function BookCard({ book }) {
  return (
    <div className="bg-white rounded-lg shadow hover:shadow-lg overflow-hidden flex flex-col">
      <img
        src={
          book.imageURL && book.imageURL.trim() !== ''
            ? book.imageURL
            : 'https://raw.githubusercontent.com/importantmedia/stock-defaults/main/book-placeholder.svg'
        }
        alt={book.title}
        className="w-full h-48 object-cover"
      />
      <div className="p-4 flex-1 flex flex-col justify-between">
        <h3 className="font-bold text-lg text-gray-800">{book.title}</h3>
        <p className="text-gray-600 text-sm mb-1">by {book.author}</p>
        <p className="text-xs text-gray-500 mb-1">ISBN: {book.isbn}</p>
        <span className="inline-block bg-gray-100 text-gray-500 px-2 py-0.5 rounded mb-1 text-xs">
          {book.condition}
        </span>
        <p className="text-blue-600 font-bold text-lg mb-2">₹{book.price}</p>
        <div className="flex gap-2 pt-2">
          <Link
            to={`/books/${book._id}`}
            className="flex-1 py-2 rounded bg-blue-600 text-white text-center font-medium hover:bg-blue-700"
          >
            Buy
          </Link>
          {book.exchangeAvailable && (
            <Link
              to={`/exchange/${book._id}`}
              className="flex-1 py-2 rounded border border-blue-600 text-blue-600 text-center font-medium hover:bg-blue-50"
            >
              Exchange
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

export default function BrowseBooks() {
  const [books, setBooks] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchParams] = useSearchParams();

  const search = searchParams.get('search') || '';
  const category = searchParams.get('category') || '';

  useEffect(() => {
    async function fetchBooks() {
      setLoading(true);
      try {
        const params = {};
        if (search) params.search = search;
        if (category) params.category = category;
        const res = await bookAPI.getAll(params);
        setBooks(res.data.books || []);
        setError(null);
      } catch (err) {
        setError('Unable to fetch books');
      }
      setLoading(false);
    }
    fetchBooks();
  }, [search, category]);

  // The crucial filter: Only display available books
  const availableBooks = books.filter(
    book => book.isActive !== false && book.forSale !== false
  );

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Browse Books</h1>
      {loading && <div className="text-blue-600 mb-6">Loading...</div>}
      {error && <div className="text-red-600 mb-6">{error}</div>}
      <div className="grid gap-6 grid-cols-1 md:grid-cols-3">
        {availableBooks.map(book => (
          <BookCard book={book} key={book._id} />
        ))}
      </div>
      {!loading && availableBooks.length === 0 && !error && (
        <div className="text-center text-gray-500 mt-12">
          No books found. Add one!
        </div>
      )}
    </div>
  );
}
