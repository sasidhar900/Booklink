async function read(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'error' });
  if (!response.ok) return null;
  return response.json();
}

// Provider metadata is a suggestion. Always let the seller correct it.
export async function metadata(isbn) {
  if (!/^(\d{9}[\dX]|\d{13})$/.test(isbn)) return null;
  const url = new URL('https://www.googleapis.com/books/v1/volumes');
  url.searchParams.set('q', 'isbn:' + isbn);
  if (process.env.GOOGLE_BOOKS_API_KEY) url.searchParams.set('key', process.env.GOOGLE_BOOKS_API_KEY);
  const google = await read(url).catch(() => null);
  const info = google?.items?.find(item => item.volumeInfo?.industryIdentifiers?.some(i => i.identifier === isbn))?.volumeInfo;
  if (info?.title) return {
    source: 'Google Books', title: info.title, author: info.authors?.join(', '),
    year: info.publishedDate?.slice(0, 4), publisher: info.publisher, description: info.description?.slice(0, 4000)
  };
  const library = await read('https://openlibrary.org/api/books?bibkeys=ISBN:' + isbn + '&format=json&jscmd=data').catch(() => null);
  const item = library?.['ISBN:' + isbn];
  if (!item?.title || /discount code|promo code|https?:\/\//i.test(item.title)) return null;
  return {
    source: 'Open Library', title: item.title, author: item.authors?.map(a => a.name).join(', '),
    year: item.publish_date?.match(/\d{4}/)?.[0], publisher: item.publishers?.[0]?.name
  };
}
