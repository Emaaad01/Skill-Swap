const { planSetup } = require('../scripts/dbSetupPlan');

describe('db:setup plan', () => {
  test('default: schema, catalog and demo data, in that order', () => {
    expect(planSetup({})).toEqual({ files: ['schema.sql', 'seed_reference.sql', 'seed_demo.sql'] });
  });

  test('--no-demo skips the demo users', () => {
    expect(planSetup({ args: ['--no-demo'] })).toEqual({ files: ['schema.sql', 'seed_reference.sql'] });
  });

  test('local database with users: allowed (developers re-run it often)', () => {
    expect(planSetup({ isProduction: false, existingUsers: 12 }).files).toHaveLength(3);
  });

  test('production database that is still empty: allowed', () => {
    expect(planSetup({ isProduction: true, existingUsers: 0 }).files).toHaveLength(3);
  });

  test('production database with users: refused, because schema.sql would delete everything', () => {
    const plan = planSetup({ isProduction: true, existingUsers: 3 });
    expect(plan.files).toBeUndefined();
    expect(plan.refuse).toMatch(/--reset/);
  });

  test('production with --reset: allowed on purpose', () => {
    expect(planSetup({ args: ['--reset'], isProduction: true, existingUsers: 3 }).files).toHaveLength(3);
  });
});
