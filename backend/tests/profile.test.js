// P2 tests: profile update, password change, avatar upload/delete. Case #15 is from the
// Stage 3 table in docs/backend-design.md section 16. DB and Cloudinary are mocked.
process.env.NODE_ENV = 'test';

jest.mock('../src/config/db', () => ({ ping: jest.fn(), pool: { end: jest.fn() } }));
jest.mock('../src/repositories/user.repository', () => require('./helpers/fakeUserRepository'));
jest.mock('../src/services/imageStorage', () => ({
  isAvailable: jest.fn(() => true),
  uploadAvatar: jest.fn(),
  deleteImage: jest.fn(async () => {}),
}));

const request = require('supertest');
const app = require('../src/app');
const users = require('../src/repositories/user.repository');
const imageStorage = require('../src/services/imageStorage');

const EMAIL = 'sara@example.com';
const PASSWORD = 'secret123';

// Smallest valid headers for each format (the server checks the first bytes).
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100)]);

let agent;

beforeEach(async () => {
  users._reset();
  jest.clearAllMocks();
  imageStorage.isAvailable.mockReturnValue(true);
  agent = request.agent(app);
  await agent.post('/api/auth/register').send({ name: 'Sara Ahmad', email: EMAIL, password: PASSWORD });
});

describe('PATCH /api/me', () => {
  test('updates only the sent fields, trims text', async () => {
    const res = await agent.patch('/api/me').send({ name: '  Sara A.  ', city: ' Irbid ', learningMode: 'online' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: 'Sara A.', city: 'Irbid', learningMode: 'online', bio: null });
  });

  test('Arabic bio is saved; empty string clears it', async () => {
    let res = await agent.patch('/api/me').send({ bio: 'أحب تعليم البرمجة 👩‍💻' });
    expect(res.body.data.bio).toBe('أحب تعليم البرمجة 👩‍💻');

    res = await agent.patch('/api/me').send({ bio: '' });
    expect(res.status).toBe(200);
    expect(res.body.data.bio).toBeNull();
  });

  test('cannot change email, role or status through this route', async () => {
    const res = await agent.patch('/api/me').send({ email: 'x@y.com', role: 'admin', status: 'active' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ email: EMAIL, role: 'user' });
  });

  test('invalid values → 422 with field details', async () => {
    const res = await agent.patch('/api/me').send({ learningMode: 'sometimes', bio: 'x'.repeat(501) });
    expect(res.status).toBe(422);
    expect(res.body.error.details).toEqual([
      { field: 'bio', message: 'Bio must be at most 500 characters' },
      { field: 'learningMode', message: 'Learning mode must be one of: online, in_person, both' },
    ]);
  });

  test('empty body → 200, nothing changes', async () => {
    const res = await agent.patch('/api/me');
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Sara Ahmad');
  });

  test('without login → 401', async () => {
    const res = await request(app).patch('/api/me').send({ name: 'Hacker' });
    expect(res.status).toBe(401);
  });
});

describe('PATCH /api/me/password', () => {
  const login = (password) => request(app).post('/api/auth/login').send({ email: EMAIL, password });

  test('correct current password → 204; new one works, old one does not', async () => {
    const res = await agent.patch('/api/me/password').send({ currentPassword: PASSWORD, newPassword: 'newpass456' });
    expect(res.status).toBe(204);
    expect((await login('newpass456')).status).toBe(200);
    expect((await login(PASSWORD)).status).toBe(401);
  });

  test('wrong current password → 422 on currentPassword (not 401, user stays logged in)', async () => {
    const res = await agent.patch('/api/me/password').send({ currentPassword: 'wrong1234', newPassword: 'newpass456' });
    expect(res.status).toBe(422);
    expect(res.body.error.details).toEqual([{ field: 'currentPassword', message: 'Current password is incorrect' }]);
  });

  test('weak or unchanged new password → 422', async () => {
    let res = await agent.patch('/api/me/password').send({ currentPassword: PASSWORD, newPassword: 'short1' });
    expect(res.status).toBe(422);
    expect(res.body.error.details[0].field).toBe('newPassword');

    res = await agent.patch('/api/me/password').send({ currentPassword: PASSWORD, newPassword: PASSWORD });
    expect(res.body.error.details).toEqual([
      { field: 'newPassword', message: 'New password must be different from the current one' },
    ]);
  });
});

describe('PUT /api/me/avatar', () => {
  test('valid PNG → 200 { avatarUrl }, shown on /me', async () => {
    imageStorage.uploadAvatar.mockResolvedValueOnce({ url: 'https://res.cloudinary.com/demo/a1.png', publicId: 'skill-swap/avatars/a1' });

    const res = await agent.put('/api/me/avatar').attach('avatar', PNG, { filename: 'me.png', contentType: 'image/png' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { avatarUrl: 'https://res.cloudinary.com/demo/a1.png' } });
    expect(imageStorage.uploadAvatar).toHaveBeenCalledWith(expect.any(Buffer));

    const me = await agent.get('/api/me');
    expect(me.body.data.avatarUrl).toBe('https://res.cloudinary.com/demo/a1.png');
    expect(me.body.data.avatarPublicId).toBeUndefined();
  });

  test('second upload deletes the previous image from Cloudinary', async () => {
    imageStorage.uploadAvatar
      .mockResolvedValueOnce({ url: 'https://res.cloudinary.com/demo/a1.png', publicId: 'old-id' })
      .mockResolvedValueOnce({ url: 'https://res.cloudinary.com/demo/a2.jpg', publicId: 'new-id' });

    await agent.put('/api/me/avatar').attach('avatar', PNG, { filename: 'a.png', contentType: 'image/png' });
    const res = await agent.put('/api/me/avatar').attach('avatar', JPEG, { filename: 'b.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(200);
    expect(imageStorage.deleteImage).toHaveBeenCalledTimes(1);
    expect(imageStorage.deleteImage).toHaveBeenCalledWith('old-id');
  });

  test('#15 file over 2 MB → 413 FILE_TOO_LARGE', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
    const res = await agent.put('/api/me/avatar').attach('avatar', big, { filename: 'big.png', contentType: 'image/png' });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
    expect(imageStorage.uploadAvatar).not.toHaveBeenCalled();
  });

  test('GIF type → 422', async () => {
    const res = await agent.put('/api/me/avatar').attach('avatar', Buffer.from('GIF89a........'), { filename: 'a.gif', contentType: 'image/gif' });
    expect(res.status).toBe(422);
    expect(res.body.error.details[0].field).toBe('avatar');
  });

  test('fake PNG (right Content-Type, wrong bytes) → 422', async () => {
    const res = await agent.put('/api/me/avatar').attach('avatar', Buffer.from('<script>alert(1)</script>'), { filename: 'x.png', contentType: 'image/png' });
    expect(res.status).toBe(422);
    expect(imageStorage.uploadAvatar).not.toHaveBeenCalled();
  });

  test('no file → 422', async () => {
    const res = await agent.put('/api/me/avatar').field('other', 'x');
    expect(res.status).toBe(422);
    expect(res.body.error.details).toEqual([{ field: 'avatar', message: 'Choose an image file to upload' }]);
  });

  test('Cloudinary not configured → 503 SERVICE_UNAVAILABLE', async () => {
    imageStorage.isAvailable.mockReturnValue(false);
    const res = await agent.put('/api/me/avatar').attach('avatar', PNG, { filename: 'me.png', contentType: 'image/png' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });
});

describe('DELETE /api/me/avatar', () => {
  test('→ 204, avatar cleared, image deleted', async () => {
    users._update(EMAIL, { avatarUrl: 'https://res.cloudinary.com/demo/a1.png', avatarPublicId: 'a1' });

    const res = await agent.delete('/api/me/avatar');
    expect(res.status).toBe(204);
    expect(imageStorage.deleteImage).toHaveBeenCalledWith('a1');
    expect((await agent.get('/api/me')).body.data.avatarUrl).toBeNull();
  });
});
