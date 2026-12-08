// P7 tests: ratings (case #11 from the Stage 3 table + the average updating), public profiles,
// and abuse reports.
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
jest.mock('../src/moderation/gemini', () => ({ classify: jest.fn(async () => null), isAvailable: () => false }));

const request = require('supertest');
const app = require('../src/app');
const users = require('../src/repositories/user.repository');
const swapsRepo = require('../src/repositories/swap.repository');
const messagesRepo = require('../src/repositories/message.repository');
const ratingsRepo = require('../src/repositories/rating.repository');
const reportsRepo = require('../src/repositories/report.repository');
const { helpers: fake } = require('./helpers/fakeSkillRepositories');

const skill = {};
const agent = {};
const id = {};

async function person(key, { offers = [], wants = [] } = {}) {
  agent[key] = request.agent(app);
  const res = await agent[key].post('/api/auth/register').send({ name: key, email: `${key}@example.com`, password: 'secret123' });
  id[key] = res.body.data.id;
  for (const name of offers) await agent[key].post('/api/me/skills').send({ type: 'offer', skillId: skill[name], level: 'expert' });
  for (const name of wants) await agent[key].post('/api/me/skills').send({ type: 'want', skillId: skill[name] });
}

/** `from` asks `to`; `to` accepts; optionally both confirm → completed. Returns the swap id. */
async function swapBetween(from, to, offered, requested, { complete = true } = {}) {
  const swapId = (await agent[from].post('/api/swaps').send({ receiverId: id[to], offeredSkillId: skill[offered], requestedSkillId: skill[requested] })).body.data.id;
  await agent[to].post(`/api/swaps/${swapId}/accept`);
  if (complete) {
    await agent[from].post(`/api/swaps/${swapId}/complete`);
    await agent[to].post(`/api/swaps/${swapId}/complete`);
  }
  return swapId;
}

const rate = (who, swapId, body) => agent[who].post(`/api/swaps/${swapId}/rating`).send(body);
const profile = async (who, of) => (await agent[who].get(`/api/users/${id[of]}`)).body.data;

let saraOmar; // completed
let linaOmar; // accepted, not completed

beforeEach(async () => {
  users._reset();
  fake.reset();
  swapsRepo._reset();
  messagesRepo._reset();
  ratingsRepo._reset();
  reportsRepo._reset();
  for (const name of ['Python', 'Guitar', 'Cooking', 'Drawing']) skill[name] = fake.addSkill(name);

  await person('sara', { offers: ['Python'], wants: ['Guitar'] });
  await person('omar', { offers: ['Guitar'], wants: ['Python', 'Cooking'] });
  await person('lina', { offers: ['Cooking'] });
  await person('ali', { offers: ['Drawing'] });

  saraOmar = await swapBetween('sara', 'omar', 'Python', 'Guitar');
  linaOmar = await swapBetween('lina', 'omar', 'Cooking', 'Guitar', { complete: false });
});

describe('POST /api/swaps/:id/rating', () => {
  test('rate the other party → 201; their average and count update', async () => {
    const res = await rate('sara', saraOmar, { stars: 5, comment: '  Great teacher!  ' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ swapId: saraOmar, stars: 5, comment: 'Great teacher!', rater: { id: id.sara, name: 'sara' } });

    expect(await profile('lina', 'omar')).toMatchObject({ ratingAvg: 5, ratingCount: 1 });
    expect(await profile('lina', 'sara')).toMatchObject({ ratingAvg: 0, ratingCount: 0 }); // Sara wasn't rated
  });

  test('#11 rating before the swap is completed → 409', async () => {
    const res = await rate('lina', linaOmar, { stars: 4 });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('You can rate only after both of you confirm the swap is completed');
  });

  test('#11 rating the same swap twice → 409, average unchanged', async () => {
    expect((await rate('sara', saraOmar, { stars: 5 })).status).toBe(201);
    const again = await rate('sara', saraOmar, { stars: 1 });
    expect(again.status).toBe(409);
    expect(again.body.error.message).toBe('You already rated this swap');
    expect(await profile('lina', 'omar')).toMatchObject({ ratingAvg: 5, ratingCount: 1 });
  });

  test('average over several swaps, rounded to 2 decimals', async () => {
    await agent.ali.post('/api/me/skills').send({ type: 'want', skillId: skill.Guitar });
    await agent.omar.post('/api/me/skills').send({ type: 'want', skillId: skill.Drawing });
    const aliOmar = await swapBetween('ali', 'omar', 'Drawing', 'Guitar');
    await agent.lina.post(`/api/swaps/${linaOmar}/complete`);
    await agent.omar.post(`/api/swaps/${linaOmar}/complete`);

    await rate('sara', saraOmar, { stars: 5 });
    await rate('ali', aliOmar, { stars: 2 });
    expect(await profile('lina', 'omar')).toMatchObject({ ratingAvg: 3.5, ratingCount: 2 });

    await rate('lina', linaOmar, { stars: 4 });
    expect(await profile('sara', 'omar')).toMatchObject({ ratingAvg: 3.67, ratingCount: 3 });
  });

  test('iRated is per viewer: true for me once I rated, still false for the other person', async () => {
    const view = async (who) => (await agent[who].get(`/api/swaps/${saraOmar}`)).body.data;
    expect(await view('sara')).toMatchObject({ myRole: 'sender', iRated: false });

    await rate('sara', saraOmar, { stars: 5, comment: 'Thanks' });
    expect(await view('sara')).toMatchObject({ iRated: true });
    expect(await view('omar')).toMatchObject({ myRole: 'receiver', iRated: false });

    await rate('omar', saraOmar, { stars: 4 });
    const omarView = await view('omar');
    expect(omarView.iRated).toBe(true);
    expect(omarView.ratingBySender).toBeUndefined(); // internal fields never leave the server
    expect(omarView.ratingByReceiver).toBeUndefined();
    expect(await profile('ali', 'sara')).toMatchObject({ ratingAvg: 4, ratingCount: 1 });

    const list = (await agent.sara.get('/api/swaps').query({ status: 'completed' })).body.data;
    expect(list[0]).toMatchObject({ id: saraOmar, iRated: true });
  });

  test('invalid stars → 422; someone outside the swap → 404', async () => {
    for (const stars of [0, 6, 3.5, 'five', undefined]) {
      expect((await rate('sara', saraOmar, { stars })).status).toBe(422);
    }
    expect((await rate('sara', saraOmar, { stars: 5, comment: 'x'.repeat(501) })).status).toBe(422);
    expect((await rate('ali', saraOmar, { stars: 1 })).status).toBe(404);
  });
});

describe('GET /api/users/:id (public profile)', () => {
  test('no private fields, only approved skills', async () => {
    const pending = fake.addSkill('Lock picking', { status: 'pending' });
    fake.addUserSkill(id.omar, pending, 'offer', 'expert');
    await agent.omar.patch('/api/me').send({ bio: 'Guitar teacher', city: 'Irbid' });

    const res = await agent.sara.get(`/api/users/${id.omar}`);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data).toMatchObject({ id: id.omar, name: 'omar', bio: 'Guitar teacher', city: 'Irbid', ratingAvg: 0, ratingCount: 0 });
    expect(data.email).toBeUndefined();
    expect(data.role).toBeUndefined();
    expect(data.status).toBeUndefined();
    expect(data.offers.map((o) => o.skill.name)).toEqual(['Guitar']);
    expect(data.wants.map((w) => w.skill.name).sort()).toEqual(['Cooking', 'Python']);
    expect(data.offers[0]).toEqual({
      id: expect.any(Number),
      type: 'offer',
      level: 'expert',
      description: null,
      skill: { id: skill.Guitar, name: 'Guitar', status: 'approved', rejectionReason: null, category: null },
    });
    expect(data.wants[0].type).toBe('want');
  });

  test('suspended or unknown → 404; bad id → 422; not logged in → 401', async () => {
    users._update('ali@example.com', { status: 'suspended' });
    expect((await agent.sara.get(`/api/users/${id.ali}`)).status).toBe(404);
    expect((await agent.sara.get('/api/users/999999')).status).toBe(404);
    expect((await agent.sara.get('/api/users/abc')).status).toBe(422);
    expect((await request(app).get(`/api/users/${id.omar}`)).status).toBe(401);
  });

  test('GET /api/users/:id/ratings → newest first, with the rater, paginated', async () => {
    await rate('sara', saraOmar, { stars: 5, comment: 'first' });
    await agent.lina.post(`/api/swaps/${linaOmar}/complete`);
    await agent.omar.post(`/api/swaps/${linaOmar}/complete`);
    await rate('lina', linaOmar, { stars: 3, comment: 'second' });

    const res = await agent.ali.get(`/api/users/${id.omar}/ratings`).query({ limit: 1 });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([expect.objectContaining({ stars: 3, comment: 'second', rater: { id: id.lina, name: 'lina', avatarUrl: null } })]);
    expect(res.body.meta).toEqual({ page: 1, limit: 1, total: 2 });
  });
});

describe('POST /api/reports', () => {
  const report = (who, body) => agent[who].post('/api/reports').send(body);

  test('report a user → 201 open report', async () => {
    const res = await report('sara', { reportedUserId: id.omar, reason: '  Rude in chat  ' });
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({
      id: expect.any(Number),
      reportedUserId: id.omar,
      messageId: null,
      reason: 'Rude in chat',
      status: 'open',
      createdAt: expect.any(String),
    });
  });

  test('report a specific chat message from the other person → 201', async () => {
    const msg = (await agent.omar.post(`/api/swaps/${saraOmar}/messages`).send({ body: 'something offensive' })).body.data;
    const res = await report('sara', { reportedUserId: id.omar, messageId: msg.id, reason: 'Offensive message' });
    expect(res.status).toBe(201);
    expect(res.body.data.messageId).toBe(msg.id);
  });

  test('a message you could not see, not sent by that user, or unknown → 422 on messageId', async () => {
    const omarMsg = (await agent.omar.post(`/api/swaps/${saraOmar}/messages`).send({ body: 'hi' })).body.data;
    const saraMsg = (await agent.sara.post(`/api/swaps/${saraOmar}/messages`).send({ body: 'hello' })).body.data;

    for (const [who, messageId] of [['ali', omarMsg.id], ['sara', saraMsg.id], ['sara', 999999]]) {
      const res = await report(who, { reportedUserId: id.omar, messageId, reason: 'bad message' });
      expect(res.status).toBe(422);
      expect(res.body.error.details).toEqual([{ field: 'messageId', message: 'This message was not sent to you by this user' }]);
    }
  });

  test('same open report twice → 409; a different message is a new report', async () => {
    expect((await report('sara', { reportedUserId: id.omar, reason: 'spam spam' })).status).toBe(201);
    expect((await report('sara', { reportedUserId: id.omar, reason: 'spam again' })).status).toBe(409);

    const msg = (await agent.omar.post(`/api/swaps/${saraOmar}/messages`).send({ body: 'bad' })).body.data;
    expect((await report('sara', { reportedUserId: id.omar, messageId: msg.id, reason: 'this message' })).status).toBe(201);
    expect(reportsRepo._all()).toHaveLength(2);
  });

  test('yourself → 422; unknown user → 404; reason under 5 characters → 422; not logged in → 401', async () => {
    const self = await report('sara', { reportedUserId: id.sara, reason: 'reporting myself' });
    expect(self.status).toBe(422);
    expect(self.body.error.details[0].field).toBe('reportedUserId');
    expect((await report('sara', { reportedUserId: 999999, reason: 'who is this' })).status).toBe(404);
    const short = await report('sara', { reportedUserId: id.omar, reason: ' spam ' });
    expect(short.status).toBe(422);
    expect(short.body.error.details).toEqual([{ field: 'reason', message: 'Reason must be 5–500 characters' }]);
    expect((await request(app).post('/api/reports').send({ reportedUserId: id.omar, reason: 'spam spam' })).status).toBe(401);
  });
});
