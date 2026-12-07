// P5 tests: swap requests and their state machine. Cases #7–#10 are from the Stage 3 table
// in docs/backend-design.md section 16.
process.env.NODE_ENV = 'test';

jest.mock('../src/config/db', () => ({
  ping: jest.fn(),
  pool: { end: jest.fn() },
  withTransaction: (work) => work({}),
}));
jest.mock('../src/repositories/user.repository', () => require('./helpers/fakeUserRepository'));
jest.mock('../src/repositories/category.repository', () => require('./helpers/fakeSkillRepositories').categoryRepository);
jest.mock('../src/repositories/skill.repository', () => require('./helpers/fakeSkillRepositories').skillRepository);
jest.mock('../src/repositories/userSkill.repository', () => require('./helpers/fakeSkillRepositories').userSkillRepository);
jest.mock('../src/repositories/swap.repository', () => require('./helpers/fakeSwapRepository'));
jest.mock('../src/moderation/gemini', () => ({ classify: jest.fn(async () => null), isAvailable: () => false }));
jest.mock('../src/services/notifier', () => ({ swapCreated: jest.fn(), swapUpdated: jest.fn() }));

const request = require('supertest');
const app = require('../src/app');
const users = require('../src/repositories/user.repository');
const swapsRepo = require('../src/repositories/swap.repository');
const notifier = require('../src/services/notifier');
const { helpers: fake } = require('./helpers/fakeSkillRepositories');

const skill = {};
const agent = {};
const id = {};

async function person(key, { offers = [], wants = [] }) {
  agent[key] = request.agent(app);
  const res = await agent[key].post('/api/auth/register').send({ name: key[0].toUpperCase() + key.slice(1), email: `${key}@example.com`, password: 'secret123' });
  id[key] = res.body.data.id;
  for (const name of offers) await agent[key].post('/api/me/skills').send({ type: 'offer', skillId: skill[name], level: 'expert' });
  for (const name of wants) await agent[key].post('/api/me/skills').send({ type: 'want', skillId: skill[name] });
}

/** Sara (teaches Python) asks Omar (teaches Guitar). */
function sendRequest(body = {}) {
  return agent.sara.post('/api/swaps').send({
    receiverId: id.omar,
    offeredSkillId: skill.Python,
    requestedSkillId: skill.Guitar,
    message: 'Hi Omar!',
    ...body,
  });
}

beforeEach(async () => {
  users._reset();
  fake.reset();
  swapsRepo._reset();
  jest.clearAllMocks();
  for (const name of ['Python', 'Guitar', 'Drawing', 'Cooking']) skill[name] = fake.addSkill(name);

  await person('sara', { offers: ['Python'], wants: ['Guitar'] });
  await person('omar', { offers: ['Guitar', 'Drawing'], wants: ['Python'] });
  await person('lina', { offers: ['Cooking'] });
});

describe('POST /api/swaps', () => {
  test('valid request → 201 pending, receiver notified', async () => {
    const res = await sendRequest();
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      status: 'pending',
      message: 'Hi Omar!',
      myRole: 'sender',
      sender: { id: id.sara, name: 'Sara' },
      receiver: { id: id.omar, name: 'Omar' },
      offeredSkill: { id: skill.Python, name: 'Python' },
      requestedSkill: { id: skill.Guitar, name: 'Guitar' },
      senderCompleted: false,
      receiverCompleted: false,
    });
    expect(notifier.swapCreated).toHaveBeenCalledWith(expect.objectContaining({ id: res.body.data.id }));
  });

  test('#7 offering a skill I do not offer → 422 on offeredSkillId', async () => {
    const res = await sendRequest({ offeredSkillId: skill.Drawing });
    expect(res.status).toBe(422);
    expect(res.body.error.details).toEqual([{ field: 'offeredSkillId', message: 'You do not offer this skill' }]);
  });

  test('requesting a skill the receiver does not offer → 422 on requestedSkillId', async () => {
    const res = await sendRequest({ requestedSkillId: skill.Cooking });
    expect(res.status).toBe(422);
    expect(res.body.error.details).toEqual([{ field: 'requestedSkillId', message: 'This user does not offer this skill' }]);
  });

  test('#8 second pending request to the same user (either direction) → 409', async () => {
    expect((await sendRequest()).status).toBe(201);
    expect((await sendRequest({ requestedSkillId: skill.Drawing })).status).toBe(409);

    const reverse = await agent.omar.post('/api/swaps').send({ receiverId: id.sara, offeredSkillId: skill.Guitar, requestedSkillId: skill.Python });
    expect(reverse.status).toBe(409);
    expect(reverse.body.error.code).toBe('CONFLICT');
  });

  test('a new request is allowed once the previous one is no longer pending', async () => {
    const first = await sendRequest();
    await agent.sara.post(`/api/swaps/${first.body.data.id}/cancel`);
    expect((await sendRequest()).status).toBe(201);
  });

  test('to myself → 422; unknown or suspended user → 404', async () => {
    expect((await sendRequest({ receiverId: id.sara })).status).toBe(422);
    expect((await sendRequest({ receiverId: 999999 })).status).toBe(404);
    users._update('omar@example.com', { status: 'suspended' });
    expect((await sendRequest()).status).toBe(404);
  });

  test('missing ids → 422 with one detail per field; not logged in → 401', async () => {
    const res = await agent.sara.post('/api/swaps').send({ message: 'x'.repeat(501) });
    expect(res.status).toBe(422);
    expect(res.body.error.details.map((d) => d.field)).toEqual(['receiverId', 'offeredSkillId', 'requestedSkillId', 'message']);
    expect((await request(app).post('/api/swaps').send({})).status).toBe(401);
  });
});

describe('accept / reject / cancel', () => {
  let swapId;
  beforeEach(async () => {
    swapId = (await sendRequest()).body.data.id;
    jest.clearAllMocks();
  });

  test('receiver accepts → accepted, both notified via swapUpdated', async () => {
    const res = await agent.omar.post(`/api/swaps/${swapId}/accept`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'accepted', myRole: 'receiver' });
    expect(res.body.data.respondedAt).not.toBeNull();
    expect(notifier.swapUpdated).toHaveBeenCalledTimes(1);
  });

  test('#9 sender tries to accept own request → 403', async () => {
    const res = await agent.sara.post(`/api/swaps/${swapId}/accept`);
    expect(res.status).toBe(403);
    expect(res.body.error.message).toBe('Only the receiver can accept this request');
  });

  test('receiver rejects → rejected; sender cannot reject, receiver cannot cancel', async () => {
    expect((await agent.sara.post(`/api/swaps/${swapId}/reject`)).status).toBe(403);
    expect((await agent.omar.post(`/api/swaps/${swapId}/cancel`)).status).toBe(403);
    const res = await agent.omar.post(`/api/swaps/${swapId}/reject`);
    expect(res.body.data.status).toBe('rejected');
  });

  test('sender cancels → cancelled; then nothing else is possible (409)', async () => {
    expect((await agent.sara.post(`/api/swaps/${swapId}/cancel`)).body.data.status).toBe('cancelled');
    const late = await agent.omar.post(`/api/swaps/${swapId}/accept`);
    expect(late.status).toBe(409);
    expect(late.body.error.message).toBe('This request is already cancelled');
  });

  test('someone outside the swap → 404 for every action and for GET', async () => {
    for (const action of ['accept', 'reject', 'cancel', 'complete']) {
      expect((await agent.lina.post(`/api/swaps/${swapId}/${action}`)).status).toBe(404);
    }
    expect((await agent.lina.get(`/api/swaps/${swapId}`)).status).toBe(404);
  });

  test('race: the row changed between the check and the update → 409, not a double change', async () => {
    const original = swapsRepo.respond;
    swapsRepo.respond = jest.fn(async () => false); // as if the sender cancelled a millisecond earlier
    const res = await agent.omar.post(`/api/swaps/${swapId}/accept`);
    swapsRepo.respond = original;
    expect(res.status).toBe(409);
    expect(notifier.swapUpdated).not.toHaveBeenCalled();
  });
});

describe('POST /api/swaps/:id/complete', () => {
  let swapId;
  beforeEach(async () => {
    swapId = (await sendRequest()).body.data.id;
  });

  test('pending swap cannot be completed → 409', async () => {
    expect((await agent.sara.post(`/api/swaps/${swapId}/complete`)).status).toBe(409);
  });

  test('#10 one party confirms → still accepted; both confirm → completed', async () => {
    await agent.omar.post(`/api/swaps/${swapId}/accept`);

    const one = await agent.sara.post(`/api/swaps/${swapId}/complete`);
    expect(one.status).toBe(200);
    expect(one.body.data).toMatchObject({ status: 'accepted', senderCompleted: true, receiverCompleted: false, completedAt: null });

    const again = await agent.sara.post(`/api/swaps/${swapId}/complete`);
    expect(again.status).toBe(409);

    const both = await agent.omar.post(`/api/swaps/${swapId}/complete`);
    expect(both.body.data).toMatchObject({ status: 'completed', senderCompleted: true, receiverCompleted: true });
    expect(both.body.data.completedAt).not.toBeNull();

    const after = await agent.omar.post(`/api/swaps/${swapId}/complete`);
    expect(after.status).toBe(409);
    expect(after.body.error.message).toBe('This swap is already completed');
  });
});

describe('GET /api/swaps', () => {
  beforeEach(async () => {
    const first = (await sendRequest()).body.data.id;
    await agent.omar.post(`/api/swaps/${first}/reject`);
    await sendRequest({ requestedSkillId: skill.Drawing }); // pending
    await agent.lina.post('/api/me/skills').send({ type: 'want', skillId: skill.Python });
    await agent.lina.post('/api/swaps').send({ receiverId: id.sara, offeredSkillId: skill.Cooking, requestedSkillId: skill.Python });
  });

  test('box=all (default) → everything I am part of, newest first, with myRole', async () => {
    const res = await agent.sara.get('/api/swaps');
    expect(res.status).toBe(200);
    expect(res.body.data.map((s) => [s.sender.name, s.status, s.myRole])).toEqual([
      ['Lina', 'pending', 'receiver'],
      ['Sara', 'pending', 'sender'],
      ['Sara', 'rejected', 'sender'],
    ]);
    expect(res.body.meta).toEqual({ page: 1, limit: 12, total: 3 });
  });

  test('box and status filters', async () => {
    const incoming = await agent.sara.get('/api/swaps').query({ box: 'incoming' });
    expect(incoming.body.data.map((s) => s.sender.name)).toEqual(['Lina']);

    const outgoingPending = await agent.sara.get('/api/swaps').query({ box: 'outgoing', status: 'pending' });
    expect(outgoingPending.body.data.map((s) => s.requestedSkill.name)).toEqual(['Drawing']);
    expect(outgoingPending.body.meta.total).toBe(1);
  });

  test('others never see my swaps; bad filters → 422', async () => {
    const omar = await agent.omar.get('/api/swaps');
    expect(omar.body.data.every((s) => s.sender.id === id.omar || s.receiver.id === id.omar)).toBe(true);
    expect(omar.body.meta.total).toBe(2);
    expect((await agent.sara.get('/api/swaps').query({ box: 'spam' })).status).toBe(422);
  });

  test('GET /api/swaps/:id for a party → 200; bad id → 422', async () => {
    const list = await agent.sara.get('/api/swaps');
    const res = await agent.sara.get(`/api/swaps/${list.body.data[0].id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.myRole).toBe('receiver');
    expect((await agent.sara.get('/api/swaps/abc')).status).toBe(422);
  });
});
