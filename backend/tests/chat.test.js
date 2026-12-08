// P6 tests: chat history over REST, live chat + notifications over Socket.IO.
// A real HTTP server with Socket.IO runs on a random port; two socket.io-client connections play
// the two browsers. Case #12 is from the Stage 3 table (non-party joins a chat room).
process.env.NODE_ENV = 'test';

jest.mock('../src/config/db', () => ({ ping: jest.fn(), pool: { end: jest.fn() }, withTransaction: (work) => work({}) }));
jest.mock('../src/repositories/user.repository', () => require('./helpers/fakeUserRepository'));
jest.mock('../src/repositories/category.repository', () => require('./helpers/fakeSkillRepositories').categoryRepository);
jest.mock('../src/repositories/skill.repository', () => require('./helpers/fakeSkillRepositories').skillRepository);
jest.mock('../src/repositories/userSkill.repository', () => require('./helpers/fakeSkillRepositories').userSkillRepository);
jest.mock('../src/repositories/swap.repository', () => require('./helpers/fakeSwapRepository'));
jest.mock('../src/repositories/message.repository', () => require('./helpers/fakeMessageRepository'));
jest.mock('../src/moderation/gemini', () => ({ classify: jest.fn(async () => null), isAvailable: () => false }));

const http = require('node:http');
const request = require('supertest');
const { io: connectClient } = require('socket.io-client');
const app = require('../src/app');
const { attachSocket } = require('../src/socket');
const users = require('../src/repositories/user.repository');
const swapsRepo = require('../src/repositories/swap.repository');
const messagesRepo = require('../src/repositories/message.repository');
const { helpers: fake } = require('./helpers/fakeSkillRepositories');

let server;
let io;
let baseUrl;
const skill = {};
const agent = {};
const cookie = {};
const id = {};
let sockets = [];

// ---------- helpers ----------

async function person(key, { offers = [], wants = [] }) {
  agent[key] = request.agent(app);
  const res = await agent[key].post('/api/auth/register').send({ name: key, email: `${key}@example.com`, password: 'secret123' });
  id[key] = res.body.data.id;
  cookie[key] = res.headers['set-cookie'].find((c) => c.startsWith('token=')).split(';')[0];
  for (const name of offers) await agent[key].post('/api/me/skills').send({ type: 'offer', skillId: skill[name], level: 'expert' });
  for (const name of wants) await agent[key].post('/api/me/skills').send({ type: 'want', skillId: skill[name] });
}

/** Connects like a browser that has the login cookie. Resolves on connect, rejects on connect_error. */
function connect(cookieHeader) {
  return new Promise((resolve, reject) => {
    const socket = connectClient(baseUrl, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      extraHeaders: cookieHeader ? { cookie: cookieHeader } : {},
    });
    sockets.push(socket);
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => reject(err));
  });
}

const emit = (socket, event, payload) => new Promise((resolve) => socket.emit(event, payload, resolve));

function next(socket, event, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no "${event}" within ${timeoutMs}ms`)), timeoutMs);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

/** Resolves true if `event` arrives within the wait, false otherwise. */
function arrives(socket, event, waitMs = 200) {
  return new Promise((resolve) => {
    const onEvent = () => resolve(true);
    socket.once(event, onEvent);
    setTimeout(() => {
      socket.off(event, onEvent);
      resolve(false);
    }, waitMs);
  });
}

// ---------- setup: Sara ⇄ Omar have an accepted swap; Lina is an outsider ----------

let swapId;

beforeAll(async () => {
  server = http.createServer(app);
  io = attachSocket(server);
  await new Promise((resolve) => server.listen(0, resolve));
  baseUrl = `http://localhost:${server.address().port}`;
});

afterAll(async () => {
  await new Promise((resolve) => io.close(resolve));
});

beforeEach(async () => {
  users._reset();
  fake.reset();
  swapsRepo._reset();
  messagesRepo._reset();
  for (const name of ['Python', 'Guitar', 'Cooking']) skill[name] = fake.addSkill(name);

  await person('sara', { offers: ['Python'], wants: ['Guitar'] });
  await person('omar', { offers: ['Guitar'], wants: ['Python'] });
  await person('lina', { offers: ['Cooking'] });

  swapId = (await agent.sara.post('/api/swaps').send({ receiverId: id.omar, offeredSkillId: skill.Python, requestedSkillId: skill.Guitar })).body.data.id;
  await agent.omar.post(`/api/swaps/${swapId}/accept`);
});

afterEach(() => {
  sockets.forEach((s) => s.disconnect());
  sockets = [];
});

// ---------- REST ----------

describe('REST /api/swaps/:id/messages', () => {
  test('send → 201 saved message; history is oldest first', async () => {
    const sent = await agent.sara.post(`/api/swaps/${swapId}/messages`).send({ body: '  Hi Omar 👋  ' });
    expect(sent.status).toBe(201);
    expect(sent.body.data).toMatchObject({ swapId, senderId: id.sara, body: 'Hi Omar 👋', readAt: null });

    await agent.omar.post(`/api/swaps/${swapId}/messages`).send({ body: 'أهلاً سارة' });
    const res = await agent.omar.get(`/api/swaps/${swapId}/messages`);
    expect(res.status).toBe(200);
    expect(res.body.data.map((m) => m.body)).toEqual(['Hi Omar 👋', 'أهلاً سارة']);
    expect(res.body.meta).toEqual({ hasMore: false });
  });

  test('cursors: latest page, "load older" with before, "what did I miss" with after', async () => {
    for (let i = 1; i <= 5; i += 1) await agent.sara.post(`/api/swaps/${swapId}/messages`).send({ body: `m${i}` });
    const bodies = (res) => res.body.data.map((m) => m.body);

    const latest = await agent.sara.get(`/api/swaps/${swapId}/messages`).query({ limit: 2 });
    expect(bodies(latest)).toEqual(['m4', 'm5']);
    expect(latest.body.meta.hasMore).toBe(true);

    const older = await agent.sara.get(`/api/swaps/${swapId}/messages`).query({ before: latest.body.data[0].id, limit: 2 });
    expect(bodies(older)).toEqual(['m2', 'm3']);
    expect(older.body.meta.hasMore).toBe(true);

    const missed = await agent.sara.get(`/api/swaps/${swapId}/messages`).query({ after: older.body.data[1].id });
    expect(bodies(missed)).toEqual(['m4', 'm5']);
    expect(missed.body.meta.hasMore).toBe(false);

    expect((await agent.sara.get(`/api/swaps/${swapId}/messages`).query({ after: 1, before: 3 })).status).toBe(422);
  });

  test('chat closed before accept (409), hidden from outsiders (404)', async () => {
    const pending = (await agent.lina.post('/api/swaps').send({ receiverId: id.omar, offeredSkillId: skill.Cooking, requestedSkillId: skill.Guitar })).body.data.id;
    expect((await agent.lina.get(`/api/swaps/${pending}/messages`)).status).toBe(409);
    expect((await agent.lina.post(`/api/swaps/${pending}/messages`).send({ body: 'hi' })).status).toBe(409);

    expect((await agent.lina.get(`/api/swaps/${swapId}/messages`)).status).toBe(404);
    expect((await agent.lina.post(`/api/swaps/${swapId}/messages`).send({ body: 'hi' })).status).toBe(404);
  });

  test('empty or too long message → 422', async () => {
    expect((await agent.sara.post(`/api/swaps/${swapId}/messages`).send({ body: '   ' })).status).toBe(422);
    expect((await agent.sara.post(`/api/swaps/${swapId}/messages`).send({ body: 'x'.repeat(2001) })).status).toBe(422);
  });

  test('chat stays open after the swap is completed', async () => {
    await agent.sara.post(`/api/swaps/${swapId}/complete`);
    await agent.omar.post(`/api/swaps/${swapId}/complete`);
    expect((await agent.sara.post(`/api/swaps/${swapId}/messages`).send({ body: 'Thanks!' })).status).toBe(201);
  });
});

// ---------- Socket.IO ----------

describe('Socket.IO handshake', () => {
  test('no cookie → connect_error UNAUTHENTICATED', async () => {
    await expect(connect(null)).rejects.toMatchObject({ data: { code: 'UNAUTHENTICATED' } });
  });

  test('bad token → UNAUTHENTICATED; suspended user → ACCOUNT_SUSPENDED', async () => {
    await expect(connect('token=not.a.jwt')).rejects.toMatchObject({ data: { code: 'UNAUTHENTICATED' } });
    users._update('lina@example.com', { status: 'suspended' });
    await expect(connect(cookie.lina)).rejects.toMatchObject({ data: { code: 'ACCOUNT_SUSPENDED' } });
  });
});

describe('Socket.IO chat', () => {
  let sara;
  let omar;

  beforeEach(async () => {
    [sara, omar] = await Promise.all([connect(cookie.sara), connect(cookie.omar)]);
  });

  test('#12 non-party joins the chat room → ack { error }', async () => {
    const lina = await connect(cookie.lina);
    const ack = await emit(lina, 'chat:join', { swapId });
    expect(ack).toEqual({ error: { code: 'NOT_FOUND', message: 'Swap request not found' } });
  });

  test('joining a pending swap → ack CONFLICT; bad swapId → VALIDATION_ERROR', async () => {
    const pending = (await agent.lina.post('/api/swaps').send({ receiverId: id.sara, offeredSkillId: skill.Cooking, requestedSkillId: skill.Python })).body.data.id;
    expect((await emit(sara, 'chat:join', { swapId: pending })).error.code).toBe('CONFLICT');
    expect((await emit(sara, 'chat:join', { swapId: 'abc' })).error.code).toBe('VALIDATION_ERROR');
  });

  test('two browsers chat live, and the history survives a reload', async () => {
    expect(await emit(sara, 'chat:join', { swapId })).toEqual({ ok: true });
    expect(await emit(omar, 'chat:join', { swapId })).toEqual({ ok: true });

    const incoming = next(omar, 'chat:message');
    const ack = await emit(sara, 'chat:send', { swapId, body: 'Ready for our first lesson?' });
    expect(ack.message).toMatchObject({ swapId, senderId: id.sara, body: 'Ready for our first lesson?' });

    const { message } = await incoming;
    expect(message.id).toBe(ack.message.id);

    // "reload": the message was saved before it was emitted
    const history = await agent.omar.get(`/api/swaps/${swapId}/messages`);
    expect(history.body.data.map((m) => m.body)).toEqual(['Ready for our first lesson?']);
  });

  test('a message sent through the REST fallback also reaches open chats', async () => {
    await emit(omar, 'chat:join', { swapId });
    const incoming = next(omar, 'chat:message');
    await agent.sara.post(`/api/swaps/${swapId}/messages`).send({ body: 'sent without socket' });
    expect((await incoming).message.body).toBe('sent without socket');
  });

  test('typing reaches the other person only, and only inside the room', async () => {
    await emit(sara, 'chat:join', { swapId });
    await emit(omar, 'chat:join', { swapId });

    const omarSees = next(omar, 'chat:typing');
    const saraSeesOwn = arrives(sara, 'chat:typing');
    sara.emit('chat:typing', { swapId });
    expect(await omarSees).toEqual({ swapId, userId: id.sara });
    expect(await saraSeesOwn).toBe(false);

    const lina = await connect(cookie.lina);
    const leak = arrives(omar, 'chat:typing');
    lina.emit('chat:typing', { swapId }); // not in the room → ignored
    expect(await leak).toBe(false);
  });

  test('read receipt: marks the other person’s messages read and tells the room', async () => {
    await emit(sara, 'chat:join', { swapId });
    await emit(omar, 'chat:join', { swapId });
    const { message } = await emit(sara, 'chat:send', { swapId, body: 'hello' });

    const receipt = next(sara, 'chat:read');
    expect(await emit(omar, 'chat:read', { swapId, lastMessageId: message.id })).toEqual({ ok: true });
    expect(await receipt).toEqual({ swapId, userId: id.omar, lastMessageId: message.id });
    expect(messagesRepo._all()[0].readAt).toBeInstanceOf(Date);
  });

  test('rate limit: the 11th message within 10 seconds → RATE_LIMITED', async () => {
    await emit(sara, 'chat:join', { swapId });
    for (let i = 1; i <= 10; i += 1) {
      expect((await emit(sara, 'chat:send', { swapId, body: `m${i}` })).message).toBeDefined();
    }
    const ack = await emit(sara, 'chat:send', { swapId, body: 'one too many' });
    expect(ack.error.code).toBe('RATE_LIMITED');
    expect(messagesRepo._all()).toHaveLength(10);
  });

  test('suspended while connected → next send is refused and the socket is closed', async () => {
    users._update('sara@example.com', { status: 'suspended' });
    const closed = next(sara, 'disconnect');
    const ack = await emit(sara, 'chat:send', { swapId, body: 'still here?' });
    expect(ack.error.code).toBe('ACCOUNT_SUSPENDED');
    await closed;
    expect(messagesRepo._all()).toHaveLength(0);
  });
});

describe('Socket.IO swap notifications', () => {
  test('swap:new reaches the receiver; swap:updated reaches both with their own myRole', async () => {
    const [omar, lina] = await Promise.all([connect(cookie.omar), connect(cookie.lina)]);

    const newRequest = next(omar, 'swap:new');
    const sent = await agent.lina.post('/api/swaps').send({ receiverId: id.omar, offeredSkillId: skill.Cooking, requestedSkillId: skill.Guitar });
    const { swap } = await newRequest;
    expect(swap).toMatchObject({ id: sent.body.data.id, status: 'pending', myRole: 'receiver', iRated: false });
    expect(swap.ratingBySender).toBeUndefined();

    const toLina = next(lina, 'swap:updated');
    const toOmar = next(omar, 'swap:updated');
    await agent.omar.post(`/api/swaps/${swap.id}/accept`);
    expect((await toLina).swap).toMatchObject({ status: 'accepted', myRole: 'sender' });
    expect((await toOmar).swap).toMatchObject({ status: 'accepted', myRole: 'receiver' });
  });
});
