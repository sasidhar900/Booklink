import React from 'react';
import { Link } from 'react-router-dom';
import { FiShoppingCart, FiRepeat } from 'react-icons/fi';

// BookCard expects a full Book object as prop
export default function BookCard({ book }) {
  return (
    <div className="bg-white rounded-lg shadow-md hover:shadow-lg transition-shadow overflow-hidden">
      <div className="relative">
        <img
          src={
            book.imageURL && book.imageURL.trim() !== ''
              ? book.imageURL
              : 'https://raw.githubusercontent.com/importantmedia/stock-defaults/main/book-placeholder.svg'
          }
          alt={book.title}
          className="w-full h-64 object-cover"
        />
        {book.exchangeAvailable && (
          <span className="absolute top-2 right-2 bg-green-500 text-white px-3 py-1 rounded-full text-xs">
            Exchange
          </span>
        )}
        <span className="absolute top-2 left-2 bg-gray-700 text-white px-2 py-1 rounded text-xs">
          {book.condition}
        </span>
      </div>

      <div className="p-4">
        <Link to={`/books/${book._id}`}>
          <h3 className="font-bold text-lg text-gray-800 hover:text-blue-600">
            {book.title}
          </h3>
        </Link>
        <p className="text-gray-600 text-sm">{book.author}</p>
        <p className="text-blue-600 font-bold text-lg mt-2">₹{book.price}</p>

        <div className="flex gap-2 mt-4">
          <Link
            to={`/books/${book._id}`}
            className="flex-1 flex items-center justify-center gap-2 bg-blue-600 text-white py-2 rounded hover:bg-blue-700"
          >
            <FiShoppingCart /> Buy
          </Link>
          {book.exchangeAvailable && (
            <Link
              to={`/exchange/${book._id}`}
              className="flex-1 flex items-center justify-center gap-2 border border-blue-600 text-blue-600 py-2 rounded hover:bg-blue-50"
            >
              <FiRepeat /> Exchange
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
