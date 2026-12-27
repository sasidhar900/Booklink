import mongoose from 'mongoose';
import Book from './models/Book.js';
import User from './models/User.js';
import Offer from './models/ExchangeRequest.js';
import Deal from './models/Transaction.js';

function requireState(ok, message, status = 409) {
  if (!ok) throw Object.assign(new Error(message), { status });
}

function objectId(value) {
  requireState(typeof value === 'string' && /^[a-f\d]{24}$/i.test(value), 'Invalid identifier', 400);
  return value;
}

export function reservationHours() {
  const hours = Number(process.env.RESERVATION_HOURS || 48);
  if (!Number.isFinite(hours) || hours <= 0 || hours > 720) throw Error('Invalid RESERVATION_HOURS');
  return hours;
}

function terms(offer, book, data, actor) {
  const swap = !!offer.offeredBookId;
  const amount = data.extraAmount ?? (swap ? 0 : book.price);
  requireState(typeof amount === 'number' && Number.isFinite(amount) && amount >= 0 &&
    amount <= 10000000 && Number(amount.toFixed(2)) === amount, 'Invalid rupee amount', 400);
  if (swap) {
    requireState(book.exchangeAvailable && book.mode !== 'Sell only', 'Exchange unavailable', 400);
    requireState(!amount || book.acceptCash, 'This listing only accepts a book swap', 400);
    requireState(!amount || ['requester', 'seller'].includes(data.payer), 'Select who pays the difference', 400);
  } else {
    requireState(book.mode !== 'Exchange only' && amount > 0, 'Purchase unavailable', 400);
    requireState(book.negotiable || amount === book.price, 'This listing has a fixed price', 400);
    requireState(!data.payer || data.payer === 'requester', 'Buyer must pay', 400);
  }
  const sellerPays = swap && data.payer === 'seller';
  offer.extraAmount = amount;
  offer.payerId = amount ? (sellerPays ? offer.sellerId : offer.requesterId) : null;
  offer.receiverId = amount ? (sellerPays ? offer.requesterId : offer.sellerId) : null;
  offer.history.push({ amount, actor, payerId: offer.payerId, at: new Date() });
}

const available = { sample: { $ne: true }, isActive: true, forSale: true, status: 'Published', reservationId: null };
const atomic = fn => mongoose.connection.transaction(fn, { writeConcern: { w: 'majority' } });

export function propose(actor, data, existingSession) {
  const execute = async session => {
    const reader = await User.findById(actor).session(session);
    const target = objectId(data.targetBookId);
    const offered = data.offeredBookId == null ? null : objectId(data.offeredBookId);
    const ids = [target, offered].filter(Boolean);
    // Serialize creation against acceptance so a late request cannot escape finalization.
    const books = new Map();
    for (const id of ids.sort()) {
      const book = await Book.findOneAndUpdate({ _id: id, ...available },
        { $inc: { offerSequence: 1 } }, { session, timestamps: false });
      requireState(book, 'A listing is no longer available');
      books.set(id, book);
    }
    const book = books.get(target);
    const other = books.get(offered);
    const scope = String(reader.demoOwner || reader._id);
    requireState(book.practice ? String(book.practice) === scope : !reader.demoOwner, 'Private practice listing', 403);
    requireState(!other || String(other.practice) === String(book.practice), 'Choose a book from the same practice session', 400);
    requireState(String(book.ownerId) !== actor, 'You cannot request your own book', 400);
    if (other) {
      requireState(String(other.ownerId) === actor, 'You do not own the offered book', 403);
      requireState(other.exchangeAvailable, 'Choose an exchangeable book', 400);
    }
    requireState(await User.exists({ _id: book.ownerId, isActive: true }).session(session), 'Seller unavailable');
    const offer = new Offer({
      active: true, requesterId: actor, sellerId: book.ownerId, targetBookId: target, offeredBookId: offered,
      targetTitle: book.title, offeredTitle: other?.title, targetVersion: book.__v, offeredVersion: other?.__v,
      message: data.message
    });
    terms(offer, book, data, actor);
    await offer.save({ session });
    return offer;
  };
  return existingSession ? execute(existingSession) : atomic(execute);
}

async function reserve(offer, session) {
  const target = await Book.findById(offer.targetBookId).session(session);
  const deal = new Deal({
    practice: target?.practice,
    buyerId: offer.requesterId, sellerId: offer.sellerId, bookId: offer.targetBookId,
    offeredBookId: offer.offeredBookId, exchangeRequestId: offer._id,
    targetTitle: offer.targetTitle, offeredTitle: offer.offeredTitle,
    amount: offer.extraAmount, payerId: offer.payerId, receiverId: offer.receiverId,
    transactionType: offer.offeredBookId ? 'exchange' : 'buy',
    deliveryStatus: 'reserved', expiresAt: Date.now() + reservationHours() * 3600000
  });
  const claims = [[offer.targetBookId, offer.sellerId, offer.targetVersion]];
  if (offer.offeredBookId) claims.push([offer.offeredBookId, offer.requesterId, offer.offeredVersion]);
  for (const [id, ownerId, version] of claims.sort(([a], [b]) => String(a).localeCompare(String(b)))) {
    const result = await Book.updateOne({ _id: id, ownerId, __v: version, ...available },
      { $set: { forSale: false, reservationId: deal._id, status: 'Reserved' }, $inc: { __v: 1 } }, { session });
    requireState(result.modifiedCount, 'Listing changed or unavailable. Decline or withdraw and submit again.');
  }
  await deal.save({ session });
  const ids = claims.map(([id]) => id);
  await Offer.updateMany({
    active: true, _id: { $ne: offer._id },
    $or: [{ targetBookId: { $in: ids } }, { offeredBookId: { $in: ids } }]
  }, { $set: { status: 'finalized', active: false } }, { session });
  return deal;
}

export function respond(actor, id, action, data) {
  return atomic(async session => {
    const offer = await Offer.findById(objectId(id)).session(session);
    requireState(offer?.sellerId, 'Offer not found', 404);
    const buyer = String(offer.requesterId);
    const seller = String(offer.sellerId);
    const last = offer.history.at(-1);
    const recipient = String(last.actor) === buyer ? seller : buyer;
    requireState(actor === (action === 'withdraw' ? buyer : recipient), 'Only the appropriate participant can respond', 403);
    requireState(data.revision === offer.revision, 'Offer changed. Refresh and review the latest terms.');
    if (action === 'accept' && offer.status === 'accepted') {
      return { exchange: offer, transaction: await Deal.findOne({ exchangeRequestId: id }).session(session) };
    }
    requireState(offer.active, 'Offer already closed');
    let transaction;
    if (action === 'accept' || action === 'counter') {
      const eligible = await User.countDocuments({ _id: { $in: [buyer, seller] }, isActive: true, accountVerified: true }).session(session);
      requireState(eligible === 2, 'A participant is unavailable');
    }
    if (action === 'counter') {
      const book = await Book.findOne({ _id: offer.targetBookId, __v: offer.targetVersion, ...available }).session(session);
      requireState(book, 'Listing changed or unavailable');
      requireState(offer.revision < 30, 'Negotiation limit reached');
      terms(offer, book, data, actor);
      offer.revision++;
      offer.status = 'countered';
    } else {
      if (action === 'accept') transaction = await reserve(offer, session);
      offer.active = false;
      offer.status = { accept: 'accepted', withdraw: 'withdrawn', decline: 'declined' }[action];
    }
    await offer.save({ session });
    return { exchange: offer, transaction };
  });
}

async function finish(deal, status, session) {
  deal.deliveryStatus = status;
  if (status === 'disputed') return;
  deal.endedAt = new Date();
  const completed = status === 'complete';
  const ids = [deal.bookId, deal.offeredBookId].filter(Boolean);
  const result = await Book.updateMany({ _id: { $in: ids }, reservationId: deal._id, status: 'Reserved' }, {
    $set: { isActive: !completed, forSale: !completed, status: completed ? 'Completed' : 'Published' },
    $unset: { reservationId: 1 }, $inc: { __v: 1 }
  }, { session });
  requireState(result.modifiedCount === ids.length, 'Reservation mismatch. Contact support.');
}

export function handoff(actor, id, action) {
  return atomic(async session => {
    const deal = await Deal.findById(objectId(id)).session(session);
    requireState(deal?.expiresAt, 'Reservation not found', 404);
    if (action !== 'expire') {
      requireState([String(deal.buyerId), String(deal.sellerId)].includes(actor), 'Private reservation', 403);
    }
    if (deal.deliveryStatus !== 'reserved') {
      if (action === 'expire' || (action === 'confirm' && deal.deliveryStatus === 'complete') ||
          (action === 'cancel' && deal.deliveryStatus === 'cancelled')) return deal;
      requireState(false, 'Reservation is closed or needs review');
    }
    if (deal.expiresAt <= new Date()) {
      await finish(deal, deal.confirmations.length ? 'disputed' : 'expired', session);
    } else if (action === 'cancel') {
      requireState(!deal.confirmations.length, 'Cannot cancel after a handoff confirmation');
      await finish(deal, 'cancelled', session);
    } else if (action === 'confirm') {
      if (!deal.confirmations.some(id => String(id) === actor)) deal.confirmations.push(actor);
      if (deal.confirmations.length === 2) await finish(deal, 'complete', session);
    } else return deal;
    await deal.save({ session });
    return deal;
  });
}

export async function expireReservations() {
  const due = await Deal.find({ deliveryStatus: 'reserved', expiresAt: { $lte: new Date() } })
    .select('_id').sort({ expiresAt: 1 }).limit(100);
  for (const deal of due) {
    try { await handoff(null, deal.id, 'expire'); }
    catch (err) { console.error('Reservation expiry failed', deal.id, err.name); }
  }
}
