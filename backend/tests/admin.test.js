// P8 tests: the admin dashboard API. Case #13 (normal user calls /api/admin/stats → 403) is from
// the Stage 3 table; the rest follows docs/handoff-frontend.md "Admin".
process.env.NODE_ENV = 'test';

jest.mock('../src/config/db', () => ({ ping: jest.fn(), pool: { end: jest.fn() }, withTransaction: (work) => work({}) }));
jest.mock('../src/repositories/user.repository', () => require('./helpers/fakeUserRepository'));
jest.mock('../src/repositories/category.repository', () => require('./helpers/fakeSkillRepositories').categoryRepository);
jest.mock('../src/repositories/skill.repository', () => require('./helpers/fakeSkillRepositories').skillRepository);
jest.mock('../src/repositories/userSkill.repository', () => require('./helpers/fakeSkillRepositories').userSkillRepository);
jest.mock('../src/repositories/swap.repository', () => require('./helpers/fakeSwapRepository'));
jest.mock('../src/repositories/message.repository', () => require('./helpers/fakeMessageRepository'));
jest.mock('../src/repositories/rating.repository', () => require('./helpers/fakeRatingRepository'));
jest.mock('../src/repositories/report.repository', () => require('./helpers/fakeReportRepository'));
jest.mock('../src/repositories/admin.repository', () => require('./helpers/fakeAdminRepository'));
jest.mock('../src/moderation/gemini', () => ({ classify: jest.fn(async () => null), isAvailable: () => false }));

const request = require('supertest');
const app = require('../src/app');
const users = require('../src/repositories/user.repository');
const swapsRepo = require('../src/repositories/swap.repository');
const messagesRepo = require('../src/repositories/message.repository');
const ratingsRepo = require('../src/repositories/rating.repository');
const reportsRepo = require('../src/repositories/report.repository');
const notifier = require('../src/services/notifier');
const { helpers: fake } = require('./helpers/fakeSkillRepositories');

const agent = {};
const id = {};
const skill = {};
const category = {};
let lockPickingId;

async function person(key, role = 'user') {
  agent[key] = request.agent(app);
  const res = await agent[key].post('/api/auth/register').send({ name: key[0].toUpperCase() + key.slice(1), email: `${key}@example.com`, password: 'secret123' });
  id[key] = res.body.data.id;
  if (role === 'admin') users._update(`${key}@example.com`, { role: 'admin' });
}

const asAdmin = () => agent.admin;

beforeEach(async () => {
  users._reset();
  fake.reset();
  swapsRepo._reset();
  messagesRepo._reset();
  ratingsRepo._reset();
  reportsRepo._reset();
  jest.restoreAllMocks();

  category.programming = fake.addCategory('Programming');
  category.music = fake.addCategory('Music');
  category.empty = fake.addCategory('Empty');
  skill.Python = fake.addSkill('Python', { categoryId: category.programming });
  skill.Guitar = fake.addSkill('Guitar', { categoryId: category.music });
  skill.Unused = fake.addSkill('Unused skill', { categoryId: category.music });

  await person('admin', 'admin');
  await person('boss', 'admin');
  await person('sara');
  await person('omar');
  await person('lina');

  await agent.sara.post('/api/me/skills').send({ type: 'offer', skillId: skill.Python, level: 'expert' });
  await agent.sara.post('/api/me/skills').send({ type: 'want', skillId: skill.Guitar });
  await agent.omar.post('/api/me/skills').send({ type: 'offer', skillId: skill.Guitar, level: 'expert' });
  const swapId = (await agent.sara.post('/api/swaps').send({ receiverId: id.omar, offeredSkillId: skill.Python, requestedSkillId: skill.Guitar })).body.data.id;
  await agent.omar.post(`/api/swaps/${swapId}/accept`);

  // Gemini is "unavailable" → Lina's custom skill waits for admin review.
  lockPickingId = (await agent.lina.post('/api/me/skills').send({ type: 'offer', skillName: 'Lock picking', level: 'beginner' })).body.data.skill.id;

  await agent.sara.post('/api/reports').send({ reportedUserId: id.omar, reason: 'Rude behaviour' });
});

describe('access', () => {
  test('#13 normal user calls /api/admin/stats → 403', async () => {
    const res = await agent.sara.get('/api/admin/stats');
    expect(res.status).toBe(403);
    expect(res.body.error).toEqual({ code: 'FORBIDDEN', message: 'Admins only' });
  });

  test('not logged in → 401 on every admin route', async () => {
    for (const path of ['/api/admin/stats', '/api/admin/users', '/api/admin/skills', '/api/admin/reports', '/api/admin/categories']) {
      expect((await request(app).get(path)).status).toBe(401);
    }
  });

  test('GET /api/admin/stats → the six counters', async () => {
    const res = await asAdmin().get('/api/admin/stats');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ users: 5, suspendedUsers: 0, activeSwaps: 1, completedSwaps: 0, pendingSkills: 1, openReports: 1 });
  });
});

describe('categories', () => {
  test('list with skillCount, sorted by name', async () => {
    const res = await asAdmin().get('/api/admin/categories');
    expect(res.body.data).toEqual([
      { id: category.empty, name: 'Empty', skillCount: 0 },
      { id: category.music, name: 'Music', skillCount: 2 },
      { id: category.programming, name: 'Programming', skillCount: 1 },
    ]);
  });

  test('create → 201 { id, name, skillCount: 0 }; duplicate → 409; too short → 422', async () => {
    const res = await asAdmin().post('/api/admin/categories').send({ name: '  Cooking  ' });
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({ id: expect.any(Number), name: 'Cooking', skillCount: 0 });
    expect((await asAdmin().post('/api/admin/categories').send({ name: 'cooking' })).status).toBe(409);
    expect((await asAdmin().post('/api/admin/categories').send({ name: 'C' })).status).toBe(422);
  });

  test('rename → 200; to an existing name → 409; unknown → 404', async () => {
    const res = await asAdmin().patch(`/api/admin/categories/${category.empty}`).send({ name: 'Crafts' });
    expect(res.body.data).toEqual({ id: category.empty, name: 'Crafts', skillCount: 0 });
    expect((await asAdmin().patch(`/api/admin/categories/${category.empty}`).send({ name: 'Music' })).status).toBe(409);
    expect((await asAdmin().patch('/api/admin/categories/999999').send({ name: 'Ghost' })).status).toBe(404);
  });

  test('delete an empty category → 204; one with skills → 409', async () => {
    expect((await asAdmin().delete(`/api/admin/categories/${category.empty}`)).status).toBe(204);
    const used = await asAdmin().delete(`/api/admin/categories/${category.music}`);
    expect(used.status).toBe(409);
    expect(used.body.error.message).toBe('This category has 2 skill(s); move or delete them first');
  });
});

describe('skills', () => {
  test('pending queue shows who added it and how many use it', async () => {
    const res = await asAdmin().get('/api/admin/skills').query({ status: 'pending' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      {
        id: lockPickingId,
        name: 'Lock picking',
        status: 'pending',
        moderationSource: null,
        rejectionReason: null,
        category: null,
        createdBy: { id: id.lina, name: 'Lina' },
        usageCount: 1,
        createdAt: null,
      },
    ]);
    expect(res.body.meta).toEqual({ page: 1, limit: 12, total: 1 });
  });

  test('pending list is oldest first (a review queue)', async () => {
    await agent.sara.post('/api/me/skills').send({ type: 'want', skillName: 'Origami' });
    const res = await asAdmin().get('/api/admin/skills').query({ status: 'pending' });
    expect(res.body.data.map((s) => s.name)).toEqual(['Lock picking', 'Origami']);
  });

  test('approve → visible in the public catalog, reviewed by admin', async () => {
    const res = await asAdmin().patch(`/api/admin/skills/${lockPickingId}`).send({ status: 'approved', categoryId: category.empty });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'approved', moderationSource: 'admin', rejectionReason: null, category: { id: category.empty, name: 'Empty' } });

    const catalog = await request(app).get('/api/skills').query({ q: 'lock' });
    expect(catalog.body.data.map((s) => s.name)).toEqual(['Lock picking']);
  });

  test('reject needs a reason (422); with one → the owner sees it', async () => {
    const noReason = await asAdmin().patch(`/api/admin/skills/${lockPickingId}`).send({ status: 'rejected' });
    expect(noReason.status).toBe(422);
    expect(noReason.body.error.details).toEqual([{ field: 'rejectionReason', message: 'Write a reason when rejecting a skill' }]);

    const res = await asAdmin().patch(`/api/admin/skills/${lockPickingId}`).send({ status: 'rejected', rejectionReason: 'قد تُستخدم في السرقة' });
    expect(res.body.data).toMatchObject({ status: 'rejected', rejectionReason: 'قد تُستخدم في السرقة' });

    const mine = await agent.lina.get('/api/me/skills');
    expect(mine.body.data.offers[0].skill).toMatchObject({ status: 'rejected', rejectionReason: 'قد تُستخدم في السرقة' });
  });

  test('a reason on a skill that is not rejected → 422; invalid status → 422', async () => {
    expect((await asAdmin().patch(`/api/admin/skills/${skill.Python}`).send({ rejectionReason: 'Some reason' })).status).toBe(422);
    expect((await asAdmin().patch(`/api/admin/skills/${skill.Python}`).send({ status: 'pending' })).status).toBe(422);
  });

  test('create → 201 approved by admin; same normalized name → 409', async () => {
    const res = await asAdmin().post('/api/admin/skills').send({ name: 'Public  Speaking', categoryId: category.empty });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ name: 'Public Speaking', status: 'approved', moderationSource: 'admin', createdBy: { id: id.admin }, usageCount: 0 });
    expect((await asAdmin().post('/api/admin/skills').send({ name: 'PYTHON' })).status).toBe(409);
    expect((await asAdmin().post('/api/admin/skills').send({ name: 'Chess', categoryId: 999999 })).status).toBe(422);
  });

  test('rename (clash → 409) and remove the category with null', async () => {
    expect((await asAdmin().patch(`/api/admin/skills/${skill.Unused}`).send({ name: 'guitar' })).status).toBe(409);
    const res = await asAdmin().patch(`/api/admin/skills/${skill.Unused}`).send({ name: 'Ukulele', categoryId: null });
    expect(res.body.data).toMatchObject({ name: 'Ukulele', category: null });
    expect(fake.skillRow('Ukulele')).toBeDefined();
  });

  test('delete unused → 204; used by someone → 409; unknown → 404', async () => {
    expect((await asAdmin().delete(`/api/admin/skills/${skill.Unused}`)).status).toBe(204);
    const used = await asAdmin().delete(`/api/admin/skills/${skill.Python}`);
    expect(used.status).toBe(409);
    expect(used.body.error.message).toBe('This skill is used by users or swaps; reject it instead of deleting it');
    expect((await asAdmin().delete('/api/admin/skills/999999')).status).toBe(404);
  });

  test('search and filter', async () => {
    const res = await asAdmin().get('/api/admin/skills').query({ q: 'PY', status: 'approved', categoryId: category.programming });
    expect(res.body.data.map((s) => s.name)).toEqual(['Python']);
  });
});

describe('users', () => {
  test('list with email, search by name or email, filter by status', async () => {
    const all = await asAdmin().get('/api/admin/users');
    expect(all.body.meta.total).toBe(5);
    expect(all.body.data[0]).toEqual({
      id: id.lina, name: 'Lina', email: 'lina@example.com', role: 'user', status: 'active',
      city: null, ratingAvg: 0, ratingCount: 0, createdAt: expect.any(String),
    });
    expect((await asAdmin().get('/api/admin/users').query({ q: 'SAR' })).body.data.map((u) => u.name)).toEqual(['Sara']);
    expect((await asAdmin().get('/api/admin/users').query({ q: 'omar@' })).body.data.map((u) => u.name)).toEqual(['Omar']);
  });

  test('suspend → next request 403 ACCOUNT_SUSPENDED, sockets closed; re-activate → works again', async () => {
    const spy = jest.spyOn(notifier, 'disconnectUser');

    const res = await asAdmin().patch(`/api/admin/users/${id.omar}`).send({ status: 'suspended' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: id.omar, status: 'suspended' });
    expect(spy).toHaveBeenCalledWith(id.omar);

    const blocked = await agent.omar.get('/api/me');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('ACCOUNT_SUSPENDED');
    expect((await asAdmin().get('/api/admin/users').query({ status: 'suspended' })).body.data.map((u) => u.name)).toEqual(['Omar']);
    expect((await asAdmin().get('/api/admin/stats')).body.data.suspendedUsers).toBe(1);

    await asAdmin().patch(`/api/admin/users/${id.omar}`).send({ status: 'active' });
    expect((await agent.omar.get('/api/me')).status).toBe(200);
  });

  test('yourself or another admin → 403; unknown → 404; bad status → 422', async () => {
    expect((await asAdmin().patch(`/api/admin/users/${id.admin}`).send({ status: 'suspended' })).status).toBe(403);
    expect((await asAdmin().patch(`/api/admin/users/${id.boss}`).send({ status: 'suspended' })).status).toBe(403);
    expect((await asAdmin().patch('/api/admin/users/999999').send({ status: 'suspended' })).status).toBe(404);
    expect((await asAdmin().patch(`/api/admin/users/${id.sara}`).send({ status: 'banned' })).status).toBe(422);
  });
});

describe('reports', () => {
  test('list → reporter, reported user and (when given) the message', async () => {
    const swapId = swapsRepo._all()[0].id;
    const msg = (await agent.omar.post(`/api/swaps/${swapId}/messages`).send({ body: 'offensive text' })).body.data;
    await agent.sara.post('/api/reports').send({ reportedUserId: id.omar, messageId: msg.id, reason: 'This message' });

    const res = await asAdmin().get('/api/admin/reports').query({ status: 'open' });
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(2);
    expect(res.body.data[0]).toEqual({
      id: expect.any(Number), status: 'open', reason: 'This message', createdAt: expect.any(String), resolvedAt: null,
      reporter: { id: id.sara, name: 'Sara' },
      reportedUser: { id: id.omar, name: 'Omar', status: 'active' },
      message: { id: msg.id, swapId, body: 'offensive text' },
    });
    expect(res.body.data[1].message).toBeNull();
  });

  test('resolve → 200 with resolvedAt; closing again → 409; bad status → 422', async () => {
    const reportId = reportsRepo._all()[0].id;
    const res = await asAdmin().patch(`/api/admin/reports/${reportId}`).send({ status: 'resolved' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'resolved' });
    expect(res.body.data.resolvedAt).not.toBeNull();

    const again = await asAdmin().patch(`/api/admin/reports/${reportId}`).send({ status: 'dismissed' });
    expect(again.status).toBe(409);
    expect(again.body.error.message).toBe('This report is already resolved');

    expect((await asAdmin().patch(`/api/admin/reports/${reportId}`).send({ status: 'open' })).status).toBe(422);
    expect((await asAdmin().get('/api/admin/stats')).body.data.openReports).toBe(0);
    expect((await asAdmin().get('/api/admin/reports').query({ status: 'resolved' })).body.meta.total).toBe(1);
  });
});
