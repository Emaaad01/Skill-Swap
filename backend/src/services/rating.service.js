// Ratings after a completed swap (design doc D15, 10.3): each party rates the OTHER once,
// 1–5 stars + optional comment. Inserting the rating and updating the average happen in one
// transaction: either both are saved or neither.
const ratings = require('../repositories/rating.repository');
const swaps = require('../repositories/swap.repository');
const { withTransaction } = require('../config/db');
const { findAsParty, roleOf } = require('./swap.service');
const notifier = require('./notifier');
const AppError = require('../utils/AppError');

async function rateSwap(userId, swapId, { stars, comment }) {
  const swap = await findAsParty(userId, swapId);
  if (swap.status !== 'completed') {
    throw AppError.conflict('You can rate only after both of you confirm the swap is completed');
  }
  const rateeId = roleOf(swap, userId) === 'sender' ? swap.receiver.id : swap.sender.id;

  const id = await withTransaction(async (conn) => {
    await ratings.lockUser(rateeId, conn);
    let ratingId;
    try {
      ratingId = await ratings.create({ swapId, raterId: userId, rateeId, stars, comment: comment || null }, conn);
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') throw AppError.conflict('You already rated this swap');
      throw err;
    }
    await ratings.recomputeUserRating(rateeId, conn);
    return ratingId;
  });

  // Both pages update (e.g. hide the "Rate" button, show the new stars).
  notifier.swapUpdated(await swaps.findById(swapId));
  return ratings.findById(id);
}

module.exports = { rateSwap };
