import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { exchangeAPI, bookAPI } from '../services/api';
import { useAuth } from '../hooks/useAuth';

export default function ExchangeRequest() {
  const { id } = useParams(); // The book being requested
  const navigate = useNavigate();
  const { user } = useAuth();

  const [targetBook, setTargetBook] = useState(null);
  const [myBooks, setMyBooks] = useState([]);
  const [form, setForm] = useState({
    offerBookId: '',
    offerMoney: '',
    notes: '',
  });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  // Helper for robust Mongoose ID comparison
  const idEq = (a, b) => String(a) === String(b);

  // Fetch target book (the book to exchange for)
  useEffect(() => {
    async function fetchBook() {
      try {
        const res = await bookAPI.getById(id);
        setTargetBook(res.data);
      } catch {
        setError('Could not load book');
      }
    }
    fetchBook();
  }, [id]);

  // Fetch user's own books for offer selection
  useEffect(() => {
    async function fetchMyBooks() {
      if (!user) return;
      try {
        const res = await bookAPI.getUserBooks(user._id);
        // Exclude the target book (can't offer the same book being requested)
        const filtered = res.data.books
          ? res.data.books.filter(b => b._id !== id && b.isActive && b.forSale && b.exchangeAvailable)
          : [];
        setMyBooks(filtered);
      } catch {
        setError('Could not load your books for exchange');
      }
    }
    fetchMyBooks();
  }, [user, id]);

  // Check if user is owner
  const isOwner = user && targetBook && (
    (targetBook.ownerId?._id && user._id === targetBook.ownerId._id) ||
    (typeof targetBook.ownerId === 'string' && user._id === targetBook.ownerId)
  );

  const handleChange = e => {
    const { name, value } = e.target;
    setForm(f => ({ ...f, [name]: value }));
  };

  const handleSubmit = async e => {
    e.preventDefault();

    // Prevent self-request (shouldn't be possible, but extra safe)
    if (isOwner) {
      setError('You cannot request your own book!');
      return;
    }

    if (!form.offerBookId && (!form.offerMoney || targetBook.mode === 'Exchange only')) {
      setError('Select an available book for exchange.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await exchangeAPI.create({
        targetBookId: id,
        offeredBookId: form.offerBookId || undefined,
        extraAmount: form.offerMoney || 0,
        message: form.notes,
      });
      alert('Exchange request sent to the seller!');
      navigate(`/books/${id}`);
    } catch (err) {
      setError(
        err.response?.data?.error ||
        'Could not send exchange request. Please make sure you are logged in and all fields are filled correctly.'
      );
    }
    setLoading(false);
  };

  if (!targetBook && !error) return <div className="py-12 text-center">Loading...</div>;
  if (error && !targetBook) return <div className="text-red-600 py-12 text-center">{error}</div>;

  return (
    <div className="max-w-xl mx-auto px-4 py-12">
      <h2 className="text-2xl font-bold text-gray-800 mb-6">
        Exchange Request for "{targetBook.title}"
      </h2>
      {isOwner ? (
        <div className="bg-red-100 text-red-700 p-6 rounded-xl text-center font-semibold">
          You cannot request your own book!
        </div>
      ) : (
        <form className="bg-white p-8 rounded-xl shadow-lg space-y-4" onSubmit={handleSubmit}>
          <label className="block mb-2 font-medium">
            Book you offer (select one from your collection)
            <select
              name="offerBookId"
              value={form.offerBookId}
              onChange={handleChange}
              className="w-full border px-3 py-2 rounded mt-1"
            >
              <option value="">Select your book...</option>
              {myBooks.map(book => (
                <option key={book._id} value={book._id}>
                  {book.title} by {book.author}
                </option>
              ))}
            </select>
          </label>
          {targetBook.acceptCash && <>
          <div className="text-xs text-gray-500 mb-2">
            Additional money (optional)
          </div>
          <input
            name="offerMoney"
            value={form.offerMoney}
            onChange={handleChange}
            className="w-full border px-3 py-2 rounded"
            type="number"
            min="0"
            placeholder="Money you offer (optional)"
          />
          </>}
          <textarea
            name="notes"
            value={form.notes}
            onChange={handleChange}
            className="w-full border px-3 py-2 rounded"
            placeholder="Extra message (optional)"
            rows={3}
          />
          <button
            type="submit"
            className="w-full bg-blue-600 text-white font-bold py-2 rounded hover:bg-blue-700 mt-4"
            disabled={loading}
          >
            {loading ? "Sending..." : "Send Exchange Request"}
          </button>
          {error && <div className="text-red-600 text-center mt-2">{error}</div>}
        </form>
      )}
    </div>
  );
}
