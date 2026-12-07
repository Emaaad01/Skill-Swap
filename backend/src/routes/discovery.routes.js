// Discovery: search users by skill, and mutual matches. Both need a logged-in user
// (the searcher is excluded from results; matches are computed from their own skills).
const { Router } = require('express');
const controller = require('../controllers/discovery.controller');
const { requireAuth } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { searchUsersRules, matchesRules } = require('../validators/discovery.validators');

const router = Router();

router.get('/search/users', requireAuth, validate(searchUsersRules), controller.searchUsers);
router.get('/matches', requireAuth, validate(matchesRules), controller.getMatches);

module.exports = router;
