import { randomBytes } from 'node:crypto';
import User from './models/User.js';
import Book from './models/Book.js';

const samples = [
  ['The Paper Garden', 'M. Sen', 'Fiction', 180, 'Hyderabad'],
  ['Small Networks', 'K. Roy', 'Technology', 320, 'Pune'],
  ['City Sketches', 'R. Rao', 'Non-fiction', 210, 'Mumbai'],
  ['Quick Calculus', 'T. Shah', 'Exam prep', 240, 'Chennai'],
  ['Forest Friends', 'A. Das', 'Children', 120, 'Bengaluru'],
  ['Field Botany', 'V. Nair', 'Textbooks', 350, 'Hyderabad'],
  ['Monsoon Letters', 'S. Rao', 'Fiction', 195, 'Pune'],
  ['Data Structures', 'N. Rai', 'Technology', 450, 'Hyderabad']
];

export async function seedPreview() {
  if (User.db.name !== 'booklink_preview') return;
  const owner = await User.findOneAndUpdate({
    email: 'catalog@booklink.invalid', isActive: false, role: 'user'
  }, { $setOnInsert: {
    name: 'BookLink samples', passwordHash: randomBytes(40).toString('hex')
  } }, { upsert: true, new: true });
  for (const [index, [title, author, category, price, city]] of samples.entries()) {
    const _id = 'b00c0000000000000000000' + index;
    await Book.updateOne({ _id, ownerId: owner._id }, { $setOnInsert: {
      title, author, category, price, city, sample: true, condition: ['Good', 'Very Good', 'Like New'][index % 3],
      exchangeAvailable: false, mode: 'Sell only', createdAt: new Date(1700000000000 + index * 1000),
      description: 'Fictional example for exploring BookLink. This copy is unavailable for purchase or exchange.'
    } }, { upsert: true, timestamps: false });
  }
}
