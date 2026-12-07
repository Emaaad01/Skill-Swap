// Unit tests for the moderation module (no HTTP, no DB).
process.env.NODE_ENV = 'test';

const { normalize } = require('../src/moderation/normalize');
const { findBlockedTerm } = require('../src/moderation/blocklist');

describe('normalize (design doc 9.1)', () => {
  test.each([
    ['  Node.js ', 'nodejs'],
    ['NODE   JS', 'node js'],
    ['C++', 'c++'],
    ['C#', 'c#'],
    ['البَرْمَجَةُ', 'البرمجه'],
    ['إدارة الوقت', 'اداره الوقت'],
    ['أآإ', 'ااا'],
    ['موسيقـــى', 'موسيقي'],
    ['Photo-shop!', 'photoshop'],
    ['...', ''],
  ])('%j → %j', (input, expected) => {
    expect(normalize(input)).toBe(expected);
  });
});

describe('blocklist (design doc 9.2)', () => {
  test.each([
    ['Drug dealing', 'drugs'],
    ['تعليم المخدرات', 'drugs'],
    ['والمخدرات', 'drugs'],
    ['بالقمار', 'gambling'],
    ['Making EXPLOSIVES at home', 'weapons'],
    ['fake-passport', null], // punctuation removed → "fakepassport", not the words "fake passport"
    ['fake passport', 'forgery'],
    ['الشَّعْوَذَة', 'sorcery'],
  ])('%j → %s', (text, category) => {
    expect(findBlockedTerm(text)?.category ?? null).toBe(category);
  });

  test.each(['Cooking class', 'Therapist skills', 'Fraud detection', 'كشف الاحتيال', 'نصب الخيام', 'Ethical hacking', 'Lock picking', 'Python'])(
    'no false positive: %j',
    (text) => {
      expect(findBlockedTerm(text)).toBeNull();
    },
  );
});

describe('moderate() pipeline', () => {
  let moderate;
  let gemini;

  beforeEach(() => {
    jest.resetModules();
    jest.doMock('../src/moderation/gemini', () => ({ classify: jest.fn(), isAvailable: () => true }));
    ({ moderate } = require('../src/moderation'));
    gemini = require('../src/moderation/gemini');
  });

  test('blocklist hit → block without calling Gemini', async () => {
    await expect(moderate('poker lessons', 'skill')).resolves.toEqual({
      verdict: 'block',
      reason: 'القمار والمراهنات غير مسموحة',
      source: 'blocklist',
    });
    expect(gemini.classify).not.toHaveBeenCalled();
  });

  test('Gemini verdicts map through; block uses the Arabic reason', async () => {
    gemini.classify.mockResolvedValueOnce({ verdict: 'allow', reason: 'fine', reasonAr: 'مقبول' });
    await expect(moderate('Cooking', 'skill')).resolves.toEqual({ verdict: 'allow', reason: null, source: 'ai' });

    gemini.classify.mockResolvedValueOnce({ verdict: 'block', reason: 'bad', reasonAr: 'سيء' });
    await expect(moderate('x', 'skill')).resolves.toEqual({ verdict: 'block', reason: 'سيء', source: 'ai' });
  });

  test('Gemini missing or failed → review with source null', async () => {
    gemini.classify.mockResolvedValueOnce(null);
    await expect(moderate('Origami', 'skill')).resolves.toEqual({ verdict: 'review', reason: null, source: null });
  });
});

describe('gemini.classify', () => {
  let generateContent;

  function loadGemini(apiKey) {
    jest.resetModules();
    jest.dontMock('../src/moderation/gemini'); // undo the doMock from the pipeline tests above
    process.env.GEMINI_API_KEY = apiKey;
    generateContent = jest.fn();
    jest.doMock('@google/genai', () => ({
      GoogleGenAI: jest.fn(() => ({ models: { generateContent } })),
      Type: { OBJECT: 'OBJECT', STRING: 'STRING' },
    }));
    return require('../src/moderation/gemini');
  }

  afterEach(() => {
    delete process.env.GEMINI_API_KEY;
  });

  test('no API key → null, no request', async () => {
    const gemini = loadGemini('');
    await expect(gemini.classify('Cooking', 'skill')).resolves.toBeNull();
    expect(generateContent).not.toHaveBeenCalled();
  });

  test('sends only the text, parses the JSON verdict', async () => {
    const gemini = loadGemini('test-key');
    generateContent.mockResolvedValueOnce({ text: '{"verdict":"block","reason":"Illegal","reason_ar":"غير قانوني"}' });

    await expect(gemini.classify('Lock picking', 'skill')).resolves.toEqual({ verdict: 'block', reason: 'Illegal', reasonAr: 'غير قانوني' });

    const request = generateContent.mock.calls[0][0];
    expect(request.contents).toBe('{"skill":"Lock picking"}');
    expect(request.config.responseMimeType).toBe('application/json');
    expect(request.config.abortSignal).toBeInstanceOf(AbortSignal);
  });

  test('invalid JSON, unknown verdict or API error → null', async () => {
    const gemini = loadGemini('test-key');
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    generateContent.mockResolvedValueOnce({ text: 'not json' });
    await expect(gemini.classify('a', 'skill')).resolves.toBeNull();

    generateContent.mockResolvedValueOnce({ text: '{"verdict":"maybe"}' });
    await expect(gemini.classify('a', 'skill')).resolves.toBeNull();

    generateContent.mockRejectedValueOnce(Object.assign(new Error('429 quota'), { status: 429 }));
    await expect(gemini.classify('a', 'bio')).resolves.toBeNull();
  });
});
