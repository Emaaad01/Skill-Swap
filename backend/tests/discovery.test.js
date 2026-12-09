// P4 tests: GET /api/matches and GET /api/search/users. Phase P4 is done when the demo users
// see each other in /matches; this file sets up a small demo world and checks exactly that.
process.env.NODE_ENV = 'test';

jest.mock('../src/config/db', () => ({ ping: jest.fn(), pool: { end: jest.fn() } }));
jest.mock('../src/repositories/user.repository', () => require('./helpers/fakeUserRepository'));
jest.mock('../src/repositories/category.repository', () => require('./helpers/fakeSkillRepositories').categoryRepository);
jest.mock('../src/repositories/skill.repository', () => require('./helpers/fakeSkillRepositories').skillRepository);
jest.mock('../src/repositories/userSkill.repository', () => require('./helpers/fakeSkillRepositories').userSkillRepository);
jest.mock('../src/repositories/match.repository', () => require('./helpers/fakeDiscoveryRepositories').matchRepository);
jest.mock('../src/repositories/search.repository', () => require('./helpers/fakeDiscoveryRepositories').searchRepository);
jest.mock('../src/moderation/gemini', () => ({ classify: jest.fn(async () => null), isAvailable: () => false }));

const request = require('supertest');
const app = require('../src/app');
const users = require('../src/repositories/user.repository');
const { helpers: fake } = require('./helpers/fakeSkillRepositories');

const agents = {};
const ids = {};
const skill = {};
const category = {};

async function person(key, profile, { offers = [], wants = [] }) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name: profile.name, email: `${key}@example.com`, password: 'secret123' });
  ids[key] = res.body.data.id;
  await agent.patch('/api/me').send({ city: profile.city, learningMode: profile.learningMode });
  for (const [name, level] of offers) {
    await agent.post('/api/me/skills').send({ type: 'offer', skillId: skill[name], level });
  }
  for (const name of wants) {
    await agent.post('/api/me/skills').send({ type: 'want', skillId: skill[name] });
  }
  agents[key] = agent;
}

const names = (res) => res.body.data.map((row) => row.name);

beforeAll(async () => {
  users._reset();
  fake.reset();
  category.music = fake.addCategory('Music');
  category.other = fake.addCategory('Other');
  for (const name of ['Python', 'English', 'Cooking']) skill[name] = fake.addSkill(name, { categoryId: category.other });
  for (const name of ['Guitar', 'Drawing', 'Classical Guitar']) skill[name] = fake.addSkill(name, { categoryId: category.music });

  // Sara teaches Python + English, wants Guitar + Drawing.
  await person('sara', { name: 'Sara', city: 'Amman', learningMode: 'both' }, { offers: [['Python', 'expert'], ['English', 'intermediate']], wants: ['Guitar', 'Drawing'] });
  // Omar: perfect match (teaches Sara 2 skills, learns 1) → score 3.
  await person('omar', { name: 'Omar', city: 'Irbid', learningMode: 'both' }, { offers: [['Guitar', 'expert'], ['Drawing', 'beginner']], wants: ['Python'] });
  // Lina: teaches Guitar, wants English → score 2.
  await person('lina', { name: 'Lina', city: 'Amman', learningMode: 'online' }, { offers: [['Guitar', 'intermediate']], wants: ['English'] });
  // Ali: teaches Guitar but wants nothing Sara teaches → in search, NOT a match.
  await person('ali', { name: 'Ali', city: 'Zarqa', learningMode: 'in_person' }, { offers: [['Classical Guitar', 'expert'], ['Guitar', 'beginner']], wants: ['Cooking'] });
  // Huda would match, but she is suspended.
  await person('huda', { name: 'Huda', city: 'Amman', learningMode: 'both' }, { offers: [['Guitar', 'expert']], wants: ['Python'] });
  users._update('huda@example.com', { status: 'suspended' });
  // Kareem would match only through a PENDING skill → not a match.
  await person('kareem', { name: 'Kareem', city: 'Amman', learningMode: 'both' }, { wants: ['Python'] });
  const pendingSkill = fake.addSkill('Calligraphy', { status: 'pending' });
  fake.addUserSkill(ids.kareem, pendingSkill, 'offer', 'expert');
  fake.addUserSkill(ids.sara, pendingSkill, 'want');

  users._update('lina@example.com', { ratingAvg: 4.8, ratingCount: 10 });
  users._update('ali@example.com', { ratingAvg: 3.5, ratingCount: 2 });
  users._update('omar@example.com', { ratingAvg: 4.2, ratingCount: 5 });
});

describe('GET /api/matches', () => {
  test('Sara sees her mutual matches, best score first, with what flows each way', async () => {
    const res = await agents.sara.get('/api/matches');
    expect(res.status).toBe(200);
    expect(names(res)).toEqual(['Omar', 'Lina']);
    expect(res.body.meta).toEqual({ page: 1, limit: 12, total: 2 });

    const [omar, lina] = res.body.data;
    expect(omar).toMatchObject({
      id: ids.omar,
      city: 'Irbid',
      ratingAvg: 4.2,
      score: 3,
      theyTeachMe: [
        { skillId: skill.Drawing, name: 'Drawing', level: 'beginner' },
        { skillId: skill.Guitar, name: 'Guitar', level: 'expert' },
      ],
      iTeachThem: [{ skillId: skill.Python, name: 'Python' }],
    });
    expect(lina).toMatchObject({ score: 2, theyTeachMe: [{ name: 'Guitar' }], iTeachThem: [{ name: 'English' }] });
    expect(omar.email).toBeUndefined();
  });

  test('matching is mutual: Omar and Lina see Sara', async () => {
    expect(names(await agents.omar.get('/api/matches'))).toEqual(['Sara']);
    expect(names(await agents.lina.get('/api/matches'))).toEqual(['Sara']);
  });

  test('no match without a two-way exchange, through a pending skill, or with a suspended user', async () => {
    expect(names(await agents.ali.get('/api/matches'))).toEqual([]);
    expect(names(await agents.kareem.get('/api/matches'))).toEqual([]);
  });

  test('pagination: limit=1&page=2 → second match, total still 2', async () => {
    const res = await agents.sara.get('/api/matches').query({ limit: 1, page: 2 });
    expect(names(res)).toEqual(['Lina']);
    expect(res.body.meta).toEqual({ page: 2, limit: 1, total: 2 });
  });

  test('limit over 50 → 422; not logged in → 401', async () => {
    expect((await agents.sara.get('/api/matches').query({ limit: 51 })).status).toBe(422);
    expect((await request(app).get('/api/matches')).status).toBe(401);
  });
});

describe('GET /api/search/users', () => {
  test('q matches offered skills (normalized), one row per matching skill, sorted by rating', async () => {
    const res = await agents.sara.get('/api/search/users').query({ q: '  GUITAR ' });
    expect(res.status).toBe(200);
    expect(res.body.data.map((r) => [r.name, r.skill.name])).toEqual([
      ['Lina', 'Guitar'],
      ['Omar', 'Guitar'],
      ['Ali', 'Guitar'],
      ['Ali', 'Classical Guitar'],
    ]);
    expect(res.body.meta).toEqual({ page: 1, limit: 12, total: 4 });
    expect(res.body.data[0]).toMatchObject({ ratingAvg: 4.8, city: 'Amman', learningMode: 'online', skill: { level: 'intermediate' } });
  });

  test('every word may match the skill, its category or the person; cards list what they want to learn', async () => {
    // a category name
    expect((await agents.sara.get('/api/search/users').query({ q: 'music' })).body.meta.total).toBe(5);
    // a person's name
    expect(names(await agents.sara.get('/api/search/users').query({ q: 'omar' }))).toEqual(['Omar', 'Omar']);
    // two words: both must be found (here both in the skill name)
    const two = await agents.sara.get('/api/search/users').query({ q: 'classical guitar' });
    expect(two.body.data.map((r) => [r.name, r.skill.name])).toEqual([['Ali', 'Classical Guitar']]);
    // skill + city-less person name: "guitar lina" → only Lina's Guitar
    expect(names(await agents.sara.get('/api/search/users').query({ q: 'guitar lina' }))).toEqual(['Lina']);
    // nothing matches every word
    expect((await agents.sara.get('/api/search/users').query({ q: 'guitar cooking' })).body.data).toEqual([]);

    const omar = (await agents.sara.get('/api/search/users').query({ q: 'drawing' })).body.data[0];
    expect(omar).toMatchObject({
      name: 'Omar',
      skill: { name: 'Drawing', category: { id: category.music, name: 'Music' } },
      wants: [{ id: skill.Python, name: 'Python' }],
    });
  });

  test('your own offers are listed and marked isMine; suspended users never appear', async () => {
    const mine = await agents.sara.get('/api/search/users').query({ q: 'python' });
    expect(mine.body.data.map((r) => [r.name, r.isMine])).toEqual([['Sara', true]]);
    const others = await agents.omar.get('/api/search/users').query({ q: 'python' });
    expect(others.body.data.map((r) => [r.name, r.isMine])).toEqual([['Sara', false]]);
    const guitar = await agents.omar.get('/api/search/users').query({ q: 'guitar' });
    expect(names(guitar)).not.toContain('Huda');
  });

  test('filters: level, city, mode (online includes "both"), category', async () => {
    const q = (extra) => agents.sara.get('/api/search/users').query({ q: 'guitar', ...extra });

    expect(names(await q({ level: 'expert' }))).toEqual(['Omar', 'Ali']);
    expect(names(await q({ city: 'amman' }))).toEqual(['Lina']);
    expect(names(await q({ mode: 'online' }))).toEqual(['Lina', 'Omar']);
    expect(names(await q({ mode: 'in_person' }))).toEqual(['Omar', 'Ali', 'Ali']);
  });

  test('categoryId without q → every offer in that category', async () => {
    const res = await agents.sara.get('/api/search/users').query({ categoryId: category.music });
    expect(res.body.data.map((r) => r.skill.name).sort()).toEqual(['Classical Guitar', 'Drawing', 'Guitar', 'Guitar', 'Guitar']);
    expect(res.body.meta.total).toBe(5);
  });

  test('without q lists all offers; sort=newest puts the latest listings first', async () => {
    const res = await agents.sara.get('/api/search/users').query({ sort: 'newest', limit: 2 });
    // Ali listed his skills last (Huda is suspended, Kareem's only offer is pending).
    expect(res.body.data.map((r) => [r.name, r.skill.name])).toEqual([['Ali', 'Guitar'], ['Ali', 'Classical Guitar']]);
    // Sara 2 (her own, marked isMine) + Omar 2 + Lina 1 + Ali 2
    expect(res.body.meta).toEqual({ page: 1, limit: 2, total: 7 });
  });

  test('bad filters → 422 with details', async () => {
    const res = await agents.sara.get('/api/search/users').query({ sort: 'popular', mode: 'sometimes' });
    expect(res.status).toBe(422);
    expect(res.body.error.details.map((d) => d.field)).toEqual(['mode', 'sort']);
  });

  test('not logged in → 401', async () => {
    expect((await request(app).get('/api/search/users').query({ q: 'guitar' })).status).toBe(401);
  });
});
