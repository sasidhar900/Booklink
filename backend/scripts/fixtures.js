import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import User from '../models/User.js';
import Book from '../models/Book.js';
import { Conversation, Pair } from '../models/Conversation.js';
import Message from '../models/ChatMessage.js';
import { storePhoto } from '../photos.js';
import { propose, respond, handoff } from '../trades.js';

const shelves = {
  Technology: ['Data Structures', 'Operating Systems', 'Small Networks', 'Practical Web Design', 'Database Workshop', 'Logic in Code'],
  Fiction: ['The Last Orchard', 'Midnight Ferry', 'Salt and Sky', 'A Quiet Station', 'The Paper Garden', 'Monsoon Letters'],
  Textbooks: ['Linear Algebra', 'Modern Economics', 'Field Botany', 'Organic Chemistry', 'Applied Physics', 'World Geography'],
  'Non-fiction': ['Urban Rivers', 'Making Maps', 'Everyday Design', 'Public Gardens', 'Coastal Walks', 'Night Skies'],
  'Exam prep': ['Reasoning Lab', 'Physics Practice', 'Maths Review', 'Grammar Guide', 'Aptitude Tests', 'Quick Calculus'],
  Children: ['A Little Kite', 'Forest Friends', 'Planet Parade', 'Mango Season', 'The Lost Button', 'Moon Boat']
};
const colors = ['#1d5247', '#953e29', '#27436a', '#693b5c', '#205868', '#774921'];

// Original illustrated placeholders are deliberately labeled as sample material.
async function photo(title, category, index, inside) {
  const bg = colors[index % colors.length];
  const lines = title.split(' ').map((word, i) =>
    '<text x="40" y="' + (154 + i * 65) + '" font-size="53" font-weight="bold">' + word + '</text>').join('');
  const art = inside
    ? '<rect width="560" height="800" fill="#fff7e4"/><g fill="#294838"><text x="40" y="90" font-size="28">Sample chapter</text>' +
      Array.from({ length: 21 }, (_, i) => '<rect x="40" y="' + (125 + 28 * i) + '" width="' + (i % 6 === 5 ? 240 : 460) + '" height="5"/>').join('') + '</g>'
    : '<rect width="560" height="800" fill="' + bg + '"/><rect x="14" width="7" height="800" opacity=".16"/>' +
      '<text x="40" y="62" font-size="23">' + category.toUpperCase() + '</text>' + lines +
      '<circle cx="330" cy="510" r="164" fill="#f5bc68"/><path d="M0 640 L190 425 L420 660 L560 490 V800 H0Z" fill="#fff1d3" opacity=".8"/>' +
      '<path d="M0 570 L240 686 L560 490 V800 H0Z" fill="' + bg + '"/>';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="560" height="800" fill="#fff7e4" font-family="sans-serif">' +
    art + '<text x="40" y="757" font-size="22" fill="' + (inside ? bg : '#fff7e4') + '">BOOKLINK   /   DEMO   ' + (index + 1) + '</text></svg>';
  return storePhoto({ buffer: await sharp(Buffer.from(svg)).png().toBuffer() });
}

export async function fixtures() {
  if (User.db.name !== 'booklink_demo' || process.env.NODE_ENV !== 'demo' || await User.exists({}))
    throw Error('Expected an empty demo database');
  const passwordHash = await bcrypt.hash('Books-Demo-42', 10);
  const readers = await User.create(['Mira', 'Ravi'].map(name => ({
    name: name + ' (Demo)', email: name.toLowerCase() + '@example.com', passwordHash,
    accountVerified: true, address: { city: 'Hyderabad' }
  })));
  const [mira, ravi] = readers;
  const books = [];
  for (const [category, titles] of Object.entries(shelves)) {
    for (const title of titles) {
      const i = books.length;
      const photos = await Promise.all([false, true].map(inside => photo(title, category, i, inside)));
      books.push(await Book.create({
        title, category, ownerId: readers[i % 2].id, photos, imageURL: photos[0].url,
        author: ['N. Rai', 'K. Sen', 'A. Das', 'T. Shah'][i % 4], city: 'Hyderabad',
        price: 150 + (i % 9) * 50, negotiable: true, condition: ['Good', 'Very Good', 'Like New', 'New'][i % 4],
        description: 'Fictional demo listing. Illustrated cover and sample interior. Local pickup at the library.'
      }));
    }
  }
  mira.wishlist = [books[1].id, books[9].id];
  ravi.wishlist = [books[0].id];
  await Promise.all(readers.map(reader => reader.save()));
  await propose(mira.id, { targetBookId: books[3].id, extraAmount: 250 });
  await propose(ravi.id, { targetBookId: books[4].id, offeredBookId: books[5].id });
  for (const i of [6, 8]) {
    const request = await propose(ravi.id, { targetBookId: books[i].id });
    const { transaction } = await respond(mira.id, request.id, 'accept', { revision: 1 });
    for (const reader of readers) await handoff(reader.id, transaction.id, 'confirm');
  }
  const pair = [mira.id, ravi.id].sort().join(':');
  await Pair.create({ _id: pair, revision: 2 });
  for (const i of [11, 13]) {
    const thread = await Conversation.create({ requester: mira.id, recipient: ravi.id, pair,
      book: books[i].id, title: books[i].title, reason: 'Pickup availability', status: 'accepted', sequence: 2 });
    await Message.create(['Could we meet at the library?', 'Yes, Saturday afternoon works.'].map((message, j) => ({
      conversation: thread.id, senderId: readers[j].id, receiverId: readers[1 - j].id,
      sequence: j + 1, message, isRead: j === 0
    })));
  }
}
