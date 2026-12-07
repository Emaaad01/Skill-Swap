// /api/swaps — all routes need a logged-in user. Who may do what is checked in swap.service.
// Chat messages (P6) and ratings (P7) will be added under /api/swaps/:id/... later.
const { Router } = require('express');
const controller = require('../controllers/swap.controller');
const { requireAuth } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { createSwapRules, listSwapsRules, swapIdRules } = require('../validators/swap.validators');

const router = Router();

router.use(requireAuth);

router.post('/', validate(createSwapRules), controller.create);
router.get('/', validate(listSwapsRules), controller.list);
router.get('/:id', validate(swapIdRules), controller.getOne);
router.post('/:id/accept', validate(swapIdRules), controller.accept);
router.post('/:id/reject', validate(swapIdRules), controller.reject);
router.post('/:id/cancel', validate(swapIdRules), controller.cancel);
router.post('/:id/complete', validate(swapIdRules), controller.complete);

module.exports = router;
