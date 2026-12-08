// How a swap looks to ONE of its two users (docs/handoff-frontend.md §4.4). Used by the REST
// responses and by the socket events, so both always send the same shape.
//   myRole: 'sender' | 'receiver'
//   iRated: has this user already rated the swap?
// The repository's ratingBySender / ratingByReceiver are internal and not sent.

/** @param {'sender'|'receiver'} role */
function forRole(swap, role) {
  const { ratingBySender, ratingByReceiver, ...visible } = swap;
  const myRating = role === 'sender' ? ratingBySender : ratingByReceiver;
  return { ...visible, myRole: role, iRated: Boolean(myRating) };
}

/** The view for a user id (must be one of the two parties). */
function forUser(swap, userId) {
  return forRole(swap, swap.sender.id === userId ? 'sender' : 'receiver');
}

module.exports = { forRole, forUser };
