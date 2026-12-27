import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import User from './models/User.js';
import Book from './models/Book.js';
import { Conversation, Pair } from './models/Conversation.js';
import Message from './models/ChatMessage.js';
import { propose } from './trades.js';

// One private partner per verified reader. A second click preserves all progress.
export async function createPractice(id) {
  await mongoose.connection.transaction(async session => {
    const partnerId = new mongoose.Types.ObjectId();
    const owner = await User.findOneAndUpdate({ _id: id, demoReader: null, demoOwner: null,
      accountVerified: true, isActive: true }, { demoReader: partnerId }, { session });
    if (!owner) return;
    const city = owner.address?.city || 'Hyderabad';
    const [partner] = await User.create([{ _id: partnerId, demoOwner: owner._id, name: 'Ravi (Demo)',
      email: partnerId + '@booklink.invalid', passwordHash: randomBytes(40).toString('hex'),
      accountVerified: true, role: 'user', address: { city } }], { session });
    const books = await Book.create([
      ['Algorithms Lab', 450], ['Operating Systems', 400],
      ['Modern Economics', 280], ['Practical Physics', 300],
      ['Midnight Ferry', 175], ['Urban Rivers', 210],
      ['Linear Algebra', 350], ['Database Workshop', 350],
      ['Night Skies', 250], ['The Last Orchard', 270]
    ].map(([title, price], i) => ({
      title, price, practice: owner._id, ownerId: i % 2 ? partner._id : owner._id,
      city, author: ['A. Rao', 'T. Sen', 'S. Kumar'][i % 3], negotiable: true,
      category: i < 2 || i === 7 ? 'Technology' : i === 4 || i === 9 ? 'Fiction' : 'Textbooks',
      description: 'Private practice listing. Use it for a simulated swap or purchase. No real payment or pickup.'
    })), { session, ordered: true });
    await User.updateOne({ _id: id }, { $addToSet: { wishlist: books[7]._id } }, { session });
    await User.updateOne({ _id: partnerId }, { $addToSet: { wishlist: books[6]._id } }, { session });
    await propose(partner.id, { targetBookId: books[0].id, offeredBookId: books[1].id,
      extraAmount: 50, payer: 'requester', message: 'Would my book plus ₹50 work?' }, session);
    await propose(partner.id, { targetBookId: books[2].id, extraAmount: 240,
      message: 'Can you do ₹240 for this copy?' }, session);
    const pair = [id, partner.id].sort().join(':');
    await Pair.create([{ _id: pair, revision: 2 }], { session });
    await Conversation.create([{ requester: partnerId, recipient: id, book: books[4]._id,
      title: books[4].title, pair, status: 'pending', reason: 'Book condition',
      intro: 'Are there notes in the margins?', expires: new Date(Date.now() + 7 * 86400000) }], { session });
    const [chat] = await Conversation.create([{ requester: partnerId, recipient: id, book: books[8]._id,
      title: books[8].title, pair, status: 'accepted', reason: 'Pickup availability', sequence: 1 }], { session });
    await Message.create([{ senderId: partnerId, receiverId: id, conversation: chat._id, sequence: 1,
      message: 'Demo chat · Would Saturday at the library work?' }], { session });
  });
}
