// Swap requests and their lifecycle (design doc D14, section 10.3):
//
//   pending ──accept (receiver)──▶ accepted ──both confirm──▶ completed
//      ├────reject (receiver)──▶ rejected
//      └────cancel (sender)────▶ cancelled
//
// Anything else is 409 CONFLICT. Only the two users of a swap can see it (404 for anyone else).
const swaps = require('../repositories/swap.repository');
const users = require('../repositories/user.repository');
const userSkills = require('../repositories/userSkill.repository');
const { withTransaction } = require('../config/db');
const notifier = require('./notifier');
const swapView = require('./swapView');
const AppError = require('../utils/AppError');

// action → which state it starts from, the state it leads to, and who may do it
const RESPONSES = {
  accept: { to: 'accepted', by: 'receiver' },
  reject: { to: 'rejected', by: 'receiver' },
  cancel: { to: 'cancelled', by: 'sender' },
};

/** The swap as this user sees it: adds myRole + iRated (see swapView.js). */
function present(swap, userId) {
  return swapView.forUser(swap, userId);
}

function roleOf(swap, userId) {
  if (swap.sender.id === userId) return 'sender';
  if (swap.receiver.id === userId) return 'receiver';
  return null;
}

/** Loads the swap; 404 if it doesn't exist OR the user isn't one of its two parties. */
async function findAsParty(userId, swapId) {
  const swap = await swaps.findById(swapId);
  if (!swap || !roleOf(swap, userId)) throw AppError.notFound('Swap request not found');
  return swap;
}

async function createSwap(senderId, { receiverId, offeredSkillId, requestedSkillId, message }) {
  if (receiverId === senderId) {
    throw AppError.validation([{ field: 'receiverId', message: 'You cannot send a swap request to yourself' }]);
  }

  const receiver = await users.findById(receiverId);
  if (!receiver || receiver.status !== 'active') throw AppError.notFound('User not found');

  const [iOfferIt, theyOfferIt] = await Promise.all([
    userSkills.hasApprovedOffer(senderId, offeredSkillId),
    userSkills.hasApprovedOffer(receiverId, requestedSkillId),
  ]);
  const problems = [];
  if (!iOfferIt) problems.push({ field: 'offeredSkillId', message: 'You do not offer this skill' });
  if (!theyOfferIt) problems.push({ field: 'requestedSkillId', message: 'This user does not offer this skill' });
  if (problems.length) throw AppError.validation(problems);

  const id = await withTransaction(async (conn) => {
    await swaps.lockUsers([senderId, receiverId], conn);
    if (await swaps.hasPendingBetween(senderId, receiverId, conn)) {
      throw AppError.conflict('There is already a pending swap request between you and this user');
    }
    return swaps.create({ senderId, receiverId, offeredSkillId, requestedSkillId, message: message || null }, conn);
  });

  const swap = await swaps.findById(id);
  notifier.swapCreated(swap);
  return present(swap, senderId);
}

async function listSwaps(userId, { box = 'all', status }, { limit, offset }) {
  const { rows, total } = await swaps.listForUser({ userId, box, status, limit, offset });
  return { rows: rows.map((swap) => present(swap, userId)), total };
}

async function getSwap(userId, swapId) {
  return present(await findAsParty(userId, swapId), userId);
}

/** accept / reject / cancel a pending request. */
async function respond(userId, swapId, action) {
  const rule = RESPONSES[action];
  const swap = await findAsParty(userId, swapId);

  if (roleOf(swap, userId) !== rule.by) {
    throw AppError.forbidden(`Only the ${rule.by} can ${action} this request`);
  }
  if (swap.status !== 'pending') {
    throw AppError.conflict(`This request is already ${swap.status}`);
  }
  // Conditional update: if the other user changed it a moment ago, nothing changes → 409.
  if (!(await swaps.respond(swapId, rule.to))) {
    throw AppError.conflict('This request was just changed, please refresh');
  }

  const updated = await swaps.findById(swapId);
  notifier.swapUpdated(updated);
  return present(updated, userId);
}

/** One party confirms the swap happened; when both have confirmed it becomes "completed". */
async function complete(userId, swapId) {
  const swap = await findAsParty(userId, swapId);
  const role = roleOf(swap, userId);

  if (swap.status !== 'accepted') {
    throw AppError.conflict(
      swap.status === 'completed' ? 'This swap is already completed' : `Only accepted swaps can be completed (this one is ${swap.status})`,
    );
  }
  if (!(await swaps.markCompleted(swapId, role))) {
    throw AppError.conflict('You already confirmed this swap, waiting for the other person');
  }
  await swaps.completeIfBothConfirmed(swapId);

  const updated = await swaps.findById(swapId);
  notifier.swapUpdated(updated);
  return present(updated, userId);
}

module.exports = { createSwap, listSwaps, getSwap, respond, complete, findAsParty, roleOf, present, RESPONSES };
