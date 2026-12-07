// Real-time notifications to users. P5 only calls these hooks; P6 connects them to Socket.IO
// (swap:new to the receiver, swap:updated to both users, design doc section 11).
// Keeping one module means services never need to know about sockets.

/** A new swap request was sent. */
function swapCreated(swap) {} // eslint-disable-line no-unused-vars

/** A swap changed state (accepted, rejected, cancelled, completed, or one side confirmed). */
function swapUpdated(swap) {} // eslint-disable-line no-unused-vars

module.exports = { swapCreated, swapUpdated };
