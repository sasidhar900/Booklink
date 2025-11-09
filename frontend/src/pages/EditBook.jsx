import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { bookAPI } from '../services/api';
import { useAuth } from '../hooks/useAuth';

const isValidImageUrl = url => !url || /^https?:\/\/[^ "]+$/.test(url);

export default function EditBook() {
  const { user } = useAuth();
  const { id } = useParams();
  const [form, setForm] = useState({
    title: '',
    author: '',
    price: '',
    condition: 'Good',
    description: '',
    exchangeAvailable: false,
    imageURL: '',
  });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    async function fetchBook() {
      try {
        const res = await bookAPI.getById(id);
        if (!res.data) {
          setError('Book not found');
          setLoading(false);
          return;
        }
        if (!user || user._id !== res.data.ownerId._id) {
          setError('Unauthorized: Only the owner can edit this book.');
          setLoading(false);
          return;
        }
        setForm({
          title: res.data.title || '',
          author: res.data.author || '',
          price: res.data.price || '',
          condition: res.data.condition || 'Good',
          description: res.data.description || '',
          exchangeAvailable: !!res.data.exchangeAvailable,
          imageURL: res.data.imageURL || '',
        });
        setError(null);
      } catch (err) {
        setError('Failed to load book.');
      }
      setLoading(false);
    }
    fetchBook();
  }, [id, user]);

  const handleChange = e => {
    const { name, value, type, checked } = e.target;
    setForm(f => ({
      ...f,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async e => {
    e.preventDefault();

    if (!isValidImageUrl(form.imageURL)) {
      setError("Image URL must start with http:// or https://");
      return;
    }

    setLoading(true);
    try {
      await bookAPI.update(id, form);
      navigate(`/books/${id}`);
    } catch (err) {
      setError(err.response?.data?.error || "Error updating book");
    }
    setLoading(false);
  };

  if (loading) return <div className="py-12 text-center">Loading...</div>;
  if (error) return <div className="text-red-500 py-12 text-center">{error}</div>;

  return (
    <div className="max-w-xl mx-auto px-4 py-12">
      <h2 className="text-2xl font-bold text-gray-800 mb-6">Edit Book</h2>
      <form className="bg-white p-8 rounded-xl shadow-lg space-y-4" onSubmit={handleSubmit} autoComplete="off">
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
        <button type="submit"
          className="w-full bg-blue-600 text-white font-bold py-2 rounded hover:bg-blue-700 mt-4"
          disabled={loading || !isValidImageUrl(form.imageURL)}>
          {loading ? "Saving..." : "Save Changes"}
        </button>
        {error && <div className="text-red-600 text-center mt-2">{error}</div>}
      </form>
    </div>
  );
}
