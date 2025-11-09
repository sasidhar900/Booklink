import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import BookCard from '../components/BookCard';
import { FiArrowRight } from 'react-icons/fi';
import { bookAPI } from '../services/api'; // Adjust import if needed

export default function Home() {
  const [featuredBooks, setFeaturedBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Fetch featured books (could be most recent, most popular, random, etc.)
  useEffect(() => {
    async function fetchBooks() {
      setLoading(true);
      try {
        // You can adjust the filters for "featured" logic (e.g. limit, sort, etc.)
        const res = await bookAPI.getAll({ limit: 4 });
        setFeaturedBooks(res.data.books || []);
        setError(null);
      } catch (err) {
        setError('Unable to fetch featured books');
      }
      setLoading(false);
    }
    fetchBooks();
  }, []);

  const categories = [
    'Programming', 'Fiction', 'Science', 'Self-Help',
    'History', 'Mystery', 'Romance', 'Fantasy'
  ];

  return (
    <div>
      {/* Hero Section */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-800 text-white py-20">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <h1 className="text-5xl font-bold mb-4">Welcome to BookLink</h1>
          <p className="text-xl mb-8">Buy, sell, and exchange books with your community</p>

          <div className="flex gap-4 justify-center">
            <Link to="/books" className="bg-white text-blue-600 px-8 py-3 rounded-lg font-bold hover:bg-gray-100">
              Browse Books
            </Link>
            <Link to="/add-book" className="border-2 border-white text-white px-8 py-3 rounded-lg font-bold hover:bg-blue-700">
              List Your Book
            </Link>
          </div>
        </div>
      </div>

      {/* Featured Books */}
      <div className="max-w-7xl mx-auto px-4 py-20">
        <h2 className="text-3xl font-bold mb-8">Featured Books</h2>
        {loading && <div className="text-blue-600 mb-6">Loading...</div>}
        {error && <div className="text-red-600 mb-6">{error}</div>}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {featuredBooks.map(book => (
            <BookCard key={book._id} book={book} />
          ))}
        </div>
        {!loading && featuredBooks.length === 0 && !error && (
          <div className="text-center text-gray-500 mt-12">
            No featured books available.
          </div>
        )}
      </div>

      {/* Categories */}
      <div className="bg-gray-100 py-20">
        <div className="max-w-7xl mx-auto px-4">
          <h2 className="text-3xl font-bold mb-8">Browse by Category</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {categories.map(cat => (
              <Link
                key={cat}
                to={`/books?category=${cat}`}
                className="bg-white p-6 rounded-lg text-center font-bold hover:shadow-lg transition flex items-center justify-center gap-2"
              >
                {cat}
                <FiArrowRight />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
