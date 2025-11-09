// src/hooks/useBooks.js
import { useState, useEffect } from "react";
// You will swap this for real API later:

// MOCK DATA
const MOCK_BOOKS = [
  {
    id: '1',
    title: 'Clean Code',
    author: 'Robert C. Martin',
    isbn: '9780132350884',
    price: 499,
    condition: 'Like New',
    imageURL: 'https://images-na.ssl-images-amazon.com/images/I/41xShlnTZTL._SX374_BO1,204,203,200_.jpg',
    exchangeAvailable: true,
  },
  // ...more books
];

export function useBooks() {
  // MOCK — simulate API
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Replace this with fetch/axios call to backend later!
    setLoading(true);
    setTimeout(() => {
      setBooks(MOCK_BOOKS);
      setLoading(false);
    }, 300); // Simulate API
  }, []);

  // To support backend: 
  // Later, replace setBooks(MOCK_BOOKS) with `getBooks().then(setBooks).catch(setError)`
  return { books, loading, error };
}
