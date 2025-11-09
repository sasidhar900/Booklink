import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import api, { transactionAPI, exchangeAPI } from '../services/api';
import { useAuth } from '../hooks/useAuth';

export default function BookDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState(null);

  useEffect(() => {
    async function fetchBook() {
      try {
        setLoading(true);
        const res = await api.get(`/books/${id}`);
        setBook(res.data);
        setError(null);
      } catch (err) {
        setError('Book not found.');
        setBook(null);
      }
      setLoading(false);
    }
    fetchBook();
  }, [id]);

  const handleDelete = async () => {
    if (window.confirm("Are you sure you want to delete this book?")) {
      try {
        await api.delete(`/books/${id}`);
        navigate('/books');
      } catch {
        alert("Failed to delete book.");
      }
    }
  };

  // Buy handler
  const handleBuy = async () => {
    setActionLoading(true);
    setActionError(null);
    try {
      await transactionAPI.checkout(book._id, {
        buyerId: user._id,
        sellerId: book.ownerId._id || book.ownerId,
        amount: book.price,
        transactionType: 'buy'
      });
      alert('Buy request sent to seller!');
      // Optionally redirect to dashboard/orders
    } catch (err) {
      setActionError(
        err.response?.data?.error ||
        'Could not complete purchase. Please make sure you are logged in and the book is available.'
      );
    }
    setActionLoading(false);
  };

  // Exchange handler: Go to dedicated exchange request form
  const handleExchange = () => {
    navigate(`/exchange/${book._id}`);
  };

  // Final and foolproof owner check:
  const isOwner = user && book && (
    (book.ownerId?._id && user._id === book.ownerId._id) ||
    (typeof book.ownerId === 'string' && user._id === book.ownerId)
  );

  if (loading)
    return (
      <div className="max-w-3xl mx-auto py-16 text-center text-blue-700">Loading book...</div>
    );
  if (error || !book)
    return (
      <div className="max-w-3xl mx-auto py-16 text-center text-gray-600">
        {error}
        <div className="mt-4">
          <Link to="/books" className="text-blue-600 underline">Back to Browse</Link>
        </div>
      </div>
    );

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <div className="bg-white rounded-xl shadow-lg flex flex-col md:flex-row overflow-hidden">
        <img
          src={
            book.imageURL && book.imageURL.trim() !== ''
              ? book.imageURL
              : 'https://raw.githubusercontent.com/importantmedia/stock-defaults/main/book-placeholder.svg'
          }
          alt={book.title}
          className="w-full md:w-1/3 object-cover h-64 md:h-auto"
        />
        <div className="flex-1 p-8">
          <h1 className="text-3xl font-bold text-gray-800 mb-2">{book.title}</h1>
          <p className="text-gray-600 mb-2">by {book.author}</p>
          <span className="inline-block bg-gray-700 text-white px-2 py-1 rounded text-xs mb-2">
            {book.condition}
          </span>
          <p className="text-blue-600 font-bold text-xl mb-4">₹{book.price}</p>
          <p className="text-gray-700 mb-6">{book.description}</p>

          {/* Owner Info */}
          {book.ownerId && (
            <div className="mb-4 flex items-center gap-3">
              {book.ownerId.profileImage && (
                <img
                  src={book.ownerId.profileImage}
                  alt={book.ownerId.name}
                  className="h-8 w-8 rounded-full"
                />
              )}
              <span className="font-medium">
                {book.ownerId.name || 'Seller'}
              </span>
              {book.ownerId.phone && (
                <span className="ml-2 text-sm text-gray-500">{book.ownerId.phone}</span>
              )}
            </div>
          )}

          <div className="flex gap-4 flex-wrap">
            {/* If logged in user and NOT owner, show Buy and Exchange */}
            {user && !isOwner && (
              <>
                <button
                  onClick={handleBuy}
                  className="flex items-center gap-2 px-6 py-2 rounded bg-green-600 text-white hover:bg-green-700 font-medium"
                  disabled={actionLoading}
                >
                  Buy Now
                </button>
                {book.exchangeAvailable && (
                  <button
                    onClick={handleExchange}
                    className="flex items-center gap-2 px-6 py-2 rounded border border-blue-600 text-blue-600 hover:bg-blue-50 font-medium"
                    disabled={actionLoading}
                  >
                    Exchange
                  </button>
                )}
              </>
            )}
            {/* Owner-only actions */}
            {isOwner && (
              <>
                <Link
                  to={`/books/${book._id}/edit`}
                  className="flex items-center gap-2 px-6 py-2 rounded bg-blue-600 text-white hover:bg-blue-700 font-medium"
                >
                  Edit
                </Link>
                <button
                  onClick={handleDelete}
                  className="flex items-center gap-2 px-6 py-2 rounded bg-red-600 text-white hover:bg-red-800 font-medium"
                >
                  Delete
                </button>
              </>
            )}
            {/* If not logged in, prompt to log in */}
            {!user && (
              <div className="py-2 text-sm text-gray-600">
                <Link to="/login" className="text-blue-600 underline">
                  Log in
                </Link>{" "}
                to buy or exchange.
              </div>
            )}
            {actionError && (
              <div className="w-full text-red-500 font-medium mt-2">{actionError}</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
