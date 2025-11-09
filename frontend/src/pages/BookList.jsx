import React, { useEffect, useState } from 'react';
import api from '../services/api';
import BookCard from '../components/BookCard';

export default function BookList() {
  const [books, setBooks] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchBooks() {
      setLoading(true);
      try {
        const res = await api.get('/books');
        setBooks(res.data.books || []);
        setError(null);
      } catch (err) {
        setError('Unable to fetch books');
      }
      setLoading(false);
    }
    fetchBooks();
  }, []);

  // Only show books that are for sale AND active.
  const availableBooks = books.filter(
    book => book.isActive !== false && book.forSale !== false
  );

  return (
    <div className="max-w-5xl mx-auto py-10 px-4">
      <h1 className="text-2xl font-bold mb-8 text-gray-800">Browse Books</h1>
      {loading && <div className="text-blue-600 mb-6">Loading...</div>}
      {error && <div className="text-red-600 mb-6">{error}</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-7">
        {availableBooks.map(book => (
          <BookCard key={book._id} book={book} />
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
