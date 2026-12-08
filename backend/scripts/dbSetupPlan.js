// Decides which of Marwa's SQL files `npm run db:setup` runs, and whether it is safe to run them.
// Kept apart from db-setup.js (which talks to MySQL) so it can be unit-tested.

const SCHEMA = 'schema.sql'; // drops every table, then creates them
const REFERENCE = 'seed_reference.sql'; // categories + approved skills catalog (permanent)
const DEMO = 'seed_demo.sql'; // demo users, swaps, chats, ratings, reports (@demo.test)

/**
 * args:           command-line flags, e.g. ['--no-demo', '--reset']
 * isProduction:   NODE_ENV=production (the live TiDB database)
 * existingUsers:  rows already in `users` (0 when the database or table is new)
 *
 * Returns { files } to run, or { refuse } with the reason to stop.
 */
function planSetup({ args = [], isProduction = false, existingUsers = 0 }) {
  const reset = args.includes('--reset');
  const withDemo = !args.includes('--no-demo');

  // schema.sql wipes everything. On the live database that must be a deliberate choice.
  if (isProduction && existingUsers > 0 && !reset) {
    return {
      refuse:
        `the production database already has ${existingUsers} user(s); schema.sql would DELETE all data. ` +
        'Run again with --reset only if that is really what you want.',
    };
  }

  const files = [SCHEMA, REFERENCE];
  if (withDemo) files.push(DEMO);
  return { files };
}

module.exports = { planSetup, SCHEMA, REFERENCE, DEMO };
