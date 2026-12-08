// Abuse reports (design doc section 1, item 10): a user reports another user, optionally pointing
// at a chat message. Admins review them in P8. Chat is not AI-moderated, so this is how chat
// abuse reaches an admin.
const reports = require('../repositories/report.repository');
const users = require('../repositories/user.repository');
const messages = require('../repositories/message.repository');
const { findAsParty } = require('./swap.service');
const AppError = require('../utils/AppError');

const BAD_MESSAGE = 'This message was not sent to you by this user';

/** The report as the reporter sees it (docs/handoff-frontend.md §4.4). */
function present(report) {
  const { id, reportedUserId, messageId, reason, status, createdAt } = report;
  return { id, reportedUserId, messageId, reason, status, createdAt };
}

async function createReport(reporterId, { reportedUserId, messageId, reason }) {
  if (reportedUserId === reporterId) {
    throw AppError.validation([{ field: 'reportedUserId', message: 'You cannot report yourself' }]);
  }
  if (!(await users.findById(reportedUserId))) throw AppError.notFound('User not found');

  if (messageId) {
    // The message must be one the reported user sent, in a chat the reporter is part of:
    // you can only report what you could actually see. Anything else → 422 on messageId.
    const message = await messages.findById(messageId);
    const reporterSawIt = message && (await findAsParty(reporterId, message.swapId).then(() => true, () => false));
    if (!message || message.senderId !== reportedUserId || !reporterSawIt) {
      throw AppError.validation([{ field: 'messageId', message: BAD_MESSAGE }]);
    }
  }

  if (await reports.hasOpenDuplicate({ reporterId, reportedUserId, messageId })) {
    throw AppError.conflict('You already reported this; an admin will review it');
  }

  const id = await reports.create({ reporterId, reportedUserId, messageId: messageId || null, reason });
  return present(await reports.findById(id));
}

module.exports = { createReport };
