import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';

const isValidImageUrl = url =>
  !url || /^https?:\/\/[^ "]+$/.test(url); // Accept blank or web URLs only

export default function AddBook() {
  const [isbn, setIsbn] = useState('');
  const [form, setForm] = useState({
    title: '',
    author: '',
    description: '',
    price: '',
    condition: 'Good',
    exchangeAvailable: false,
    stripeDraft: false,
    imageURL: '', // <-- Add this line
  });
  const [autoFilled, setAutoFilled] = useState(false);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  // ISBN input handler
  const handleISBNChange = e => setIsbn(e.target.value.replace(/-/g, ''));

  // Autofill using Google Books API
  const handleAutoFill = async () => {
    setError(null);
    setLoading(true);
    const isbnKey = isbn.trim();
    try {
      const resp = await fetch(
        `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbnKey}`
      );
      const data = await resp.json();
      if (data.totalItems > 0 && data.items && data.items.length > 0) {
        const info = data.items[0].volumeInfo;
        setForm(f => ({
          ...f,
          title: info.title || '',
          author: Array.isArray(info.authors) ? info.authors.join(', ') : '',
          description: info.description || '',
          imageURL: info.imageLinks?.thumbnail || f.imageURL // Autofill image!
        }));
        setAutoFilled(true);
      } else {
        setError("No details found for this ISBN.");
        setAutoFilled(false);
      }
    } catch {
      setError("Failed to fetch details for this ISBN.");
      setAutoFilled(false);
    }
    setLoading(false);
  };

  // Form field handler
  const handleChange = e => {
    const { name, value, type, checked } = e.target;
    setForm(f => ({
      ...f,
      [name]: type === 'checkbox' ? checked : value
    }));
    setAutoFilled(false);
  };

  // Submit to backend
  const handleSubmit = async e => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (!isValidImageUrl(form.imageURL)) {
      setError("Image URL must start with http:// or https://");
      setLoading(false);
      return;
    }

    try {
      const payload = {
        title: form.title,
        author: form.author,
        isbn,
        price: form.price,
        condition: form.condition,
        description: form.description,
        exchangeAvailable: form.exchangeAvailable,
        imageURL: form.imageURL,
      };
      await api.post('/books', payload);
      navigate('/books'); // After submit, go to book list
    } catch (err) {
      setError(err.response?.data?.error || "Error adding book");
    }
    setLoading(false);
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-12">
      <h2 className="text-2xl font-bold text-gray-800 mb-6">List a New Book</h2>
      <form className="bg-white p-8 rounded-xl shadow-lg space-y-4" onSubmit={handleSubmit} autoComplete="off">
        {/* ISBN Entry */}
        <div className="flex gap-2 items-center">
          <input
            name="isbn"
            value={isbn}
            onChange={handleISBNChange}
            className="w-full border px-3 py-2 rounded"
            placeholder="ISBN (e.g. 9780132350884)"
            autoComplete="off"
          />
          <button
            type="button"
            onClick={handleAutoFill}
            className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
            disabled={loading || !isbn}
          >
            {loading ? "Auto-Filling..." : "Auto-Fill"}
          </button>
        </div>
        <div className="text-xs text-gray-500 mb-2">
          Enter ISBN and click <b>Auto-Fill</b> to pre-fill book details.
        </div>
        {/* Book Details */}
        <input name="title" value={form.title} onChange={handleChange}
          className="w-full border px-3 py-2 rounded" placeholder="Title" required />
        <input name="author" value={form.author} onChange={handleChange}
          className="w-full border px-3 py-2 rounded" placeholder="Author" required />
        <input name="price" value={form.price} onChange={handleChange} type="number"
          className="w-full border px-3 py-2 rounded" placeholder="Price" min="0" required />
        <select name="condition" value={form.condition} onChange={handleChange}
          className="w-full border px-3 py-2 rounded">
          <option value="New">New</option>
          <option value="Like New">Like New</option>
          <option value="Good">Good</option>
          <option value="Acceptable">Acceptable</option>
        </select>
        <textarea name="description" value={form.description} onChange={handleChange}
          className="w-full border px-3 py-2 rounded" placeholder="Description" rows={3} />
        <label className="flex items-center gap-2 mt-2">
          <input name="exchangeAvailable" type="checkbox"
            checked={form.exchangeAvailable} onChange={handleChange}
            className="accent-blue-600"
          />
          Available for Exchange
        </label>
        {/* Optional Image URL */}
        <div>
          <label htmlFor="imageURL" className="block font-medium mb-2">
            Cover Image URL <span className="text-gray-400 text-xs">(optional, must start with http:// or https://)</span>
          </label>
          <input
            name="imageURL"
            value={form.imageURL}
            onChange={handleChange}
            className="w-full border px-3 py-2 rounded"
            placeholder="https://example.com/my-book-cover.jpg"
            autoComplete="off"
          />
          {!isValidImageUrl(form.imageURL) && form.imageURL && (
            <div className="text-xs text-red-600 mt-1">
              Must be a valid http:// or https:// image address.
            </div>
          )}
          {isValidImageUrl(form.imageURL) && form.imageURL && (
            <img
              src={form.imageURL}
              alt="Preview"
              className="mt-3 rounded h-32 object-contain border"
            />
          )}
        </div>
        <label className="flex items-center gap-2 mt-2">
          <input
            name="stripeDraft"
            type="checkbox"
            checked={form.stripeDraft}
            disabled
            className="accent-blue-600"
          />
          Enable Stripe Payment <span className="text-xs text-gray-400">(Coming soon)</span>
        </label>
        <button type="submit"
          className="w-full bg-blue-600 text-white font-bold py-2 rounded hover:bg-blue-700 mt-4"
          disabled={loading || !isValidImageUrl(form.imageURL)}>
          {loading ? "Submitting..." : "List Book"}
        </button>
        {error && <div className="text-red-600 text-center mt-2">{error}</div>}
      </form>
    </div>
  );
}
