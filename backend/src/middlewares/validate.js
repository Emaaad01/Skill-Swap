// Runs express-validator chains, then turns any failures into one 422 VALIDATION_ERROR:
//   { error: { code, message, details: [{ field: 'email', message: 'Must be a valid email' }] } }
// Usage in a route: router.post('/register', validate(registerRules), controller.register)
const { validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

function validate(chains) {
  return async (req, res, next) => {
    for (const chain of chains) {
      await chain.run(req);
    }
    const errors = validationResult(req).array({ onlyFirstError: true });
    if (errors.length) {
      throw AppError.validation(errors.map((e) => ({ field: e.path, message: e.msg })));
    }
    next();
  };
}

module.exports = validate;
