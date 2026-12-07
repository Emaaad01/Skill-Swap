// /api/swaps — all routes need a logged-in user. Who may do what is checked in swap.service.
const { Router } = require('express');
const controller = require('../controllers/swap.controller');
const chat = require('../controllers/chat.controller');
const feedback = require('../controllers/feedback.controller');
const { requireAuth } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const {
  createSwapRules,
  listSwapsRules,
  swapIdRules,
  listMessagesRules,
  sendMessageRules,
} = require('../validators/swap.validators');
const { rateSwapRules } = require('../validators/feedback.validators');

const router = Router();

router.use(requireAuth);

router.post('/', validate(createSwapRules), controller.create);
router.get('/', validate(listSwapsRules), controller.list);
router.get('/:id', validate(swapIdRules), controller.getOne);
router.post('/:id/accept', validate(swapIdRules), controller.accept);
router.post('/:id/reject', validate(swapIdRules), controller.reject);
router.post('/:id/cancel', validate(swapIdRules), controller.cancel);
router.post('/:id/complete', validate(swapIdRules), controller.complete);

router.get('/:id/messages', validate(listMessagesRules), chat.list);
router.post('/:id/messages', validate(sendMessageRules), chat.send);

router.post('/:id/rating', validate(rateSwapRules), feedback.rateSwap);

module.exports = router;
