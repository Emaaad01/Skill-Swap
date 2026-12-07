// P3 tests: catalog, my skills CRUD, custom-skill moderation, bio moderation.
// Cases #5 and #6 are from the Stage 3 table in docs/backend-design.md section 16.
// DB repositories and Gemini are mocked; the blocklist and normalization are real.
process.env.NODE_ENV = 'test';

jest.mock('../src/config/db', () => ({ ping: jest.fn(), pool: { end: jest.fn() } }));
jest.mock('../src/repositories/user.repository', () => require('./helpers/fakeUserRepository'));
jest.mock('../src/repositories/category.repository', () => require('./helpers/fakeSkillRepositories').categoryRepository);
jest.mock('../src/repositories/skill.repository', () => require('./helpers/fakeSkillRepositories').skillRepository);
jest.mock('../src/repositories/userSkill.repository', () => require('./helpers/fakeSkillRepositories').userSkillRepository);
jest.mock('../src/moderation/gemini', () => ({ classify: jest.fn(), isAvailable: jest.fn(() => true) }));

const request = require('supertest');
const app = require('../src/app');
const users = require('../src/repositories/user.repository');
const { helpers: fake } = require('./helpers/fakeSkillRepositories');
const gemini = require('../src/moderation/gemini');

let programming;
let pythonId;
let sara;
let omar;

async function loggedInAgent(name, email) {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send({ name, email, password: 'secret123' });
  return agent;
}

beforeEach(async () => {
  users._reset();
  fake.reset();
  jest.clearAllMocks();
  gemini.classify.mockResolvedValue(null); // default: Gemini unavailable

  programming = fake.addCategory('Programming');
  fake.addCategory('Languages');
  pythonId = fake.addSkill('Python', { categoryId: programming });
  fake.addSkill('Programming Basics', { categoryId: programming });
  fake.addSkill('Pro Tools', {});
  fake.addSkill('Node.js', { categoryId: programming });

  sara = await loggedInAgent('Sara', 'sara@example.com');
  omar = await loggedInAgent('Omar', 'omar@example.com');
});

describe('catalog (public)', () => {
  test('GET /api/categories → sorted list', async () => {
    const res = await request(app).get('/api/categories');
    expect(res.status).toBe(200);
    expect(res.body.data.map((c) => c.name)).toEqual(['Languages', 'Programming']);
  });

  test('GET /api/skills?q= → approved matches, names starting with q first', async () => {
    fake.addSkill('Python for Data Science', { categoryId: programming });
    const res = await request(app).get('/api/skills').query({ q: ' PYTHON ' });
    expect(res.status).toBe(200);
    expect(res.body.data.map((s) => s.name)).toEqual(['Python', 'Python for Data Science']);
    expect(res.body.data[0].category).toEqual({ id: programming, name: 'Programming' });
  });

  test('GET /api/skills?categoryId= filters by category', async () => {
    const res = await request(app).get('/api/skills').query({ q: 'pro', categoryId: String(programming) });
    expect(res.body.data.map((s) => s.name)).toEqual(['Programming Basics']);
  });

  test('pending and rejected skills never appear', async () => {
    fake.addSkill('Pottery', { status: 'pending' });
    fake.addSkill('Poker', { status: 'rejected' });
    const res = await request(app).get('/api/skills').query({ q: 'po' });
    expect(res.body.data).toEqual([]);
  });
});

describe('POST /api/me/skills — from the catalog', () => {
  test('offer by skillId → 201 with level', async () => {
    const res = await sara.post('/api/me/skills').send({ type: 'offer', skillId: pythonId, level: 'expert', description: '5 years' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ type: 'offer', level: 'expert', description: '5 years', skill: { id: pythonId, name: 'Python', status: 'approved' } });
  });

  test('offer without level → 422', async () => {
    const res = await sara.post('/api/me/skills').send({ type: 'offer', skillId: pythonId });
    expect(res.status).toBe(422);
    expect(res.body.error.details).toEqual([{ field: 'level', message: 'Choose your level for a skill you offer' }]);
  });

  test('want ignores level', async () => {
    const res = await sara.post('/api/me/skills').send({ type: 'want', skillId: pythonId, level: 'beginner' });
    expect(res.status).toBe(201);
    expect(res.body.data.level).toBeNull();
  });

  test('both or neither of skillId / skillName → 422', async () => {
    const both = await sara.post('/api/me/skills').send({ type: 'want', skillId: pythonId, skillName: 'Python' });
    const neither = await sara.post('/api/me/skills').send({ type: 'want' });
    expect(both.status).toBe(422);
    expect(neither.status).toBe(422);
    expect(neither.body.error.details[0].field).toBe('skillId');
  });

  test('unknown skillId → 404', async () => {
    const res = await sara.post('/api/me/skills').send({ type: 'want', skillId: 999999 });
    expect(res.status).toBe(404);
  });

  test('same skill twice → 409; offering and wanting the same skill → 409', async () => {
    await sara.post('/api/me/skills').send({ type: 'want', skillId: pythonId });
    const again = await sara.post('/api/me/skills').send({ type: 'want', skillId: pythonId });
    const opposite = await sara.post('/api/me/skills').send({ type: 'offer', skillId: pythonId, level: 'beginner' });
    expect(again.status).toBe(409);
    expect(opposite.status).toBe(409);
    expect(opposite.body.error.message).toBe('You cannot offer and want the same skill');
  });

  test('without login → 401', async () => {
    const res = await request(app).post('/api/me/skills').send({ type: 'want', skillId: pythonId });
    expect(res.status).toBe(401);
  });
});

describe('POST /api/me/skills — custom names (moderation)', () => {
  test('#5 blocklisted name → 422 SKILL_REJECTED, saved as rejected, Gemini not called', async () => {
    const res = await sara.post('/api/me/skills').send({ type: 'offer', skillName: 'Drug dealing', level: 'expert' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('SKILL_REJECTED');
    expect(res.body.error.details[0]).toEqual({ field: 'skillName', message: 'تعليم أو ترويج المخدرات غير مسموح' });
    expect(gemini.classify).not.toHaveBeenCalled();
    expect(fake.skillRow('Drug dealing')).toMatchObject({ status: 'rejected', moderationSource: 'blocklist', createdBy: 1 });
  });

  test('#6 Gemini says "review" → 201, skill pending, hidden from the catalog, visible to owner', async () => {
    gemini.classify.mockResolvedValueOnce({ verdict: 'review', reason: 'Could enable burglary', reasonAr: 'قد تستخدم في السرقة' });

    const res = await sara.post('/api/me/skills').send({ type: 'offer', skillName: 'Lock picking', level: 'intermediate' });
    expect(res.status).toBe(201);
    expect(res.body.data.skill).toMatchObject({ name: 'Lock picking', status: 'pending' });
    expect(gemini.classify).toHaveBeenCalledWith('Lock picking', 'skill');

    const catalog = await request(app).get('/api/skills').query({ q: 'lock' });
    expect(catalog.body.data).toEqual([]);

    const mine = await sara.get('/api/me/skills');
    expect(mine.body.data.offers[0].skill).toMatchObject({ name: 'Lock picking', status: 'pending' });
  });

  test('Gemini "allow" → approved (source ai) and in the catalog; same name later reuses it', async () => {
    gemini.classify.mockResolvedValueOnce({ verdict: 'allow', reason: 'ok', reasonAr: 'مقبول' });

    const res = await sara.post('/api/me/skills').send({ type: 'want', skillName: '  Calligraphy   art ', categoryId: programming });
    expect(res.status).toBe(201);
    expect(res.body.data.skill).toMatchObject({ name: 'Calligraphy art', status: 'approved' });
    expect(fake.skillRow('Calligraphy art')).toMatchObject({ moderationSource: 'ai', createdBy: 1, categoryId: programming });

    // Omar types it differently: normalized name matches → no second Gemini call, no new row.
    const again = await omar.post('/api/me/skills').send({ type: 'offer', skillName: 'CALLIGRAPHY ART', level: 'expert' });
    expect(again.status).toBe(201);
    expect(again.body.data.skill.id).toBe(res.body.data.skill.id);
    expect(gemini.classify).toHaveBeenCalledTimes(1);
  });

  test('typing an existing catalog name ("node js" / "NODE.JS") uses the catalog skill', async () => {
    const res = await sara.post('/api/me/skills').send({ type: 'want', skillName: 'NODE.JS' });
    expect(res.status).toBe(201);
    expect(res.body.data.skill.name).toBe('Node.js');
    expect(gemini.classify).not.toHaveBeenCalled();
  });

  test('Gemini "block" → 422 with the Arabic reason; next user is rejected from the cache', async () => {
    gemini.classify.mockResolvedValueOnce({ verdict: 'block', reason: 'Illegal', reasonAr: 'غير قانوني في الأردن' });

    const res = await sara.post('/api/me/skills').send({ type: 'want', skillName: 'Something shady' });
    expect(res.status).toBe(422);
    expect(res.body.error.details[0].message).toBe('غير قانوني في الأردن');

    const again = await omar.post('/api/me/skills').send({ type: 'want', skillName: 'something  SHADY' });
    expect(again.status).toBe(422);
    expect(gemini.classify).toHaveBeenCalledTimes(1);
  });

  test('Gemini unavailable/failed → pending for admin review (source null)', async () => {
    const res = await sara.post('/api/me/skills').send({ type: 'want', skillName: 'Origami' });
    expect(res.status).toBe(201);
    expect(res.body.data.skill.status).toBe('pending');
    expect(fake.skillRow('Origami').moderationSource).toBeNull();
  });

  test('Arabic custom skill with diacritics; blocklist catches Arabic with prefixes', async () => {
    gemini.classify.mockResolvedValueOnce({ verdict: 'allow', reason: 'ok', reasonAr: 'مقبول' });
    const ok = await sara.post('/api/me/skills').send({ type: 'want', skillName: 'الخَطّ العربي' });
    expect(ok.status).toBe(201);

    const blocked = await sara.post('/api/me/skills').send({ type: 'want', skillName: 'تعليم القمار' });
    expect(blocked.status).toBe(422);
    expect(blocked.body.error.code).toBe('SKILL_REJECTED');
  });

  test('invalid characters or unknown category → 422', async () => {
    const chars = await sara.post('/api/me/skills').send({ type: 'want', skillName: '<script>' });
    expect(chars.status).toBe(422);
    expect(chars.body.error.details[0].field).toBe('skillName');

    const category = await sara.post('/api/me/skills').send({ type: 'want', skillName: 'Origami', categoryId: 424242 });
    expect(category.status).toBe(422);
    expect(category.body.error.details[0]).toEqual({ field: 'categoryId', message: 'Category not found' });
    expect(gemini.classify).not.toHaveBeenCalled();
  });

  test('a pending skill cannot be picked by id from someone else', async () => {
    const pendingId = fake.addSkill('Secret skill', { status: 'pending' });
    const res = await omar.post('/api/me/skills').send({ type: 'want', skillId: pendingId });
    expect(res.status).toBe(404);
  });
});

describe('GET / PATCH / DELETE /api/me/skills', () => {
  let offerId;
  let wantId;

  beforeEach(async () => {
    offerId = (await sara.post('/api/me/skills').send({ type: 'offer', skillId: pythonId, level: 'beginner' })).body.data.id;
    wantId = (await sara.post('/api/me/skills').send({ type: 'want', skillName: 'Node.js' })).body.data.id;
  });

  test('GET → { offers, wants }', async () => {
    const res = await sara.get('/api/me/skills');
    expect(res.status).toBe(200);
    expect(res.body.data.offers.map((us) => us.id)).toEqual([offerId]);
    expect(res.body.data.wants.map((us) => us.id)).toEqual([wantId]);
  });

  test('PATCH own offer → level and description updated; "" clears description', async () => {
    let res = await sara.patch(`/api/me/skills/${offerId}`).send({ level: 'expert', description: 'Django too' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ level: 'expert', description: 'Django too' });

    res = await sara.patch(`/api/me/skills/${offerId}`).send({ description: '' });
    expect(res.body.data.description).toBeNull();
  });

  test('PATCH level on a want → 422', async () => {
    const res = await sara.patch(`/api/me/skills/${wantId}`).send({ level: 'expert' });
    expect(res.status).toBe(422);
    expect(res.body.error.details[0].field).toBe('level');
  });

  test("someone else's skill → 404 for PATCH and DELETE", async () => {
    expect((await omar.patch(`/api/me/skills/${offerId}`).send({ level: 'expert' })).status).toBe(404);
    expect((await omar.delete(`/api/me/skills/${offerId}`)).status).toBe(404);
  });

  test('DELETE own → 204, gone from the list; bad id → 422', async () => {
    expect((await sara.delete(`/api/me/skills/${offerId}`)).status).toBe(204);
    expect((await sara.get('/api/me/skills')).body.data.offers).toEqual([]);
    expect((await sara.delete('/api/me/skills/abc')).status).toBe(422);
  });
});

describe('bio moderation (PATCH /api/me)', () => {
  test('blocklisted bio → 422 CONTENT_REJECTED and nothing saved', async () => {
    const res = await sara.patch('/api/me').send({ bio: 'I sell fake passport services', city: 'Amman' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('CONTENT_REJECTED');
    expect(res.body.error.details[0].field).toBe('bio');
    expect((await sara.get('/api/me')).body.data).toMatchObject({ bio: null, city: null });
  });

  test('Gemini "block" → 422; "review" or failure → saved (fail-open)', async () => {
    gemini.classify.mockResolvedValueOnce({ verdict: 'block', reason: 'Harassment', reasonAr: 'محتوى مسيء' });
    const blocked = await sara.patch('/api/me').send({ bio: 'Some rude text' });
    expect(blocked.status).toBe(422);
    expect(blocked.body.error.details[0].message).toBe('محتوى مسيء');

    gemini.classify.mockResolvedValueOnce({ verdict: 'review', reason: '?', reasonAr: '?' });
    const review = await sara.patch('/api/me').send({ bio: 'Borderline text' });
    expect(review.status).toBe(200);
    expect(review.body.data.bio).toBe('Borderline text');

    const failed = await sara.patch('/api/me').send({ bio: 'Gemini down' });
    expect(failed.status).toBe(200);
    expect(gemini.classify).toHaveBeenLastCalledWith('Gemini down', 'bio');
  });

  test('clearing the bio skips moderation', async () => {
    await sara.patch('/api/me').send({ bio: '' });
    expect(gemini.classify).not.toHaveBeenCalled();
  });
});
