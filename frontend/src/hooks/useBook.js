// src/hooks/useBook.js
import { useState, useEffect } from "react";

// Reuse mock data or backend call
import { useBooks } from "./useBooks";

// Accepts bookId
export function useBook(bookId) {
  const { books, loading: booksLoading } = useBooks();
  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!booksLoading) {
      // Mock: get book from mock array
      const foundBook = books.find(b => b.id === bookId);
      setBook(foundBook);
      setLoading(false);
    }
  }, [books, bookId, booksLoading]);

  // For backend: later swap logic to API GET `/api/books/:id`
  return { book, loading };
}
