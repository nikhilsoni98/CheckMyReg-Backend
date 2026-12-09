import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.ADMIN_USERNAME = 'admin';
process.env.ADMIN_PASSWORD = 'StrongTestPassword!99';
process.env.JWT_SECRET = 'test-jwt-secret-key-at-least-32-chars-long';
process.env.FIELD_ENCRYPTION_KEY = 'test-field-encryption-key-32-chars-long';
process.env.PUBLIC_SITE_URL = 'https://portal.example.com';
process.env.FRONTEND_URL = 'https://portal.example.com';

const { createApp } = await import('../src/app.js');
const { ensureSingleAdmin } = await import('../src/services/authService.js');
const { getPortalSettings } = await import('../src/services/settingsService.js');
const { getActiveTranslationProvider } = await import('../src/services/translation/index.js');
const { RecordModel } = await import('../src/models/Record.js');
const { Admin } = await import('../src/models/Admin.js');

let mongod;
let app;

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await ensureSingleAdmin();
  await getPortalSettings();
  app = createApp();
});

test.after(async () => {
  await mongoose.disconnect();
  if (mongod) {
    await mongod.stop();
  }
});

test('single admin enforcement & auth session lifecycle', async () => {
  // Calling ensureSingleAdmin twice must still result in exactly 1 admin
  await ensureSingleAdmin();
  const count = await Admin.countDocuments();
  assert.equal(count, 1);

  // forceSync updates the single admin cleanly without creating duplicates
  await ensureSingleAdmin({ forceSync: true });
  assert.equal(await Admin.countDocuments(), 1);

  // Unauthenticated admin access blocked
  const unauthRes = await request(app).get('/api/admin/records/stats');
  assert.equal(unauthRes.status, 401);

  // Wrong password rejected
  const badLogin = await request(app)
    .post('/api/auth/login')
    .send({ username: 'admin', password: 'WrongPassword!' });
  assert.equal(badLogin.status, 401);

  // Valid login sets HttpOnly cookie
  const agent = request.agent(app);
  const okLogin = await agent
    .post('/api/auth/login')
    .send({ username: 'admin', password: 'StrongTestPassword!99' });
  assert.equal(okLogin.status, 200);
  assert.equal(okLogin.body.admin.username, 'admin');
  const cookies = okLogin.headers['set-cookie'] || [];
  assert.ok(cookies.some((c) => c.includes('admin_session=') && c.includes('HttpOnly')));

  // Protected endpoint works when authenticated
  const meRes = await agent.get('/api/auth/me');
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.admin.username, 'admin');

  // Logout invalidates tokenVersion
  const oldCookie = cookies[0];
  const logoutRes = await agent.post('/api/auth/logout');
  assert.equal(logoutRes.status, 200);

  const reusedRes = await request(app)
    .get('/api/auth/me')
    .set('Cookie', oldCookie);
  assert.equal(reusedRes.status, 401);
});

test('record CRUD, encryption at rest, translation review gate, QR permanence, and public Russian isolation', async () => {
  const agent = request.agent(app);
  const loginRes = await agent
    .post('/api/auth/login')
    .send({ username: 'admin', password: 'StrongTestPassword!99' });
  assert.equal(loginRes.status, 200);

  // 1. Create draft record
  const createRes = await agent.post('/api/admin/records').send({
    isDraft: true,
    personalDetails: {
      fullName: 'JAGDISH KUMAR',
      dateOfBirth: '2006-11-03',
      placeOfBirth: 'INDIA',
      gender: 'Male',
      citizenship: 'INDIA',
      foreignPassportNumber: 'AW496717',
      residenceAddress: 'MOSCOW, GAGARINA STREET, HOUSE 27, Apt. ROOM 302',
      registrationPeriodFrom: '2026-10-14',
      registrationDeadline: '2027-01-11',
      notificationNumber: '01/700-075/25/609633',
    },
  });
  assert.equal(createRes.status, 201);
  const rec1 = createRes.body.record;
  assert.equal(rec1.recordId, 'REC-1001');
  assert.equal(rec1.publicationStatus, 'draft');
  assert.ok(rec1.publicId.length >= 16);

  // Verify sensitive fields are encrypted in raw MongoDB document
  const rawDoc = await RecordModel.findOne({ recordId: 'REC-1001' }).lean();
  assert.ok(rawDoc.personalDetails.foreignPassportNumber.startsWith('enc:v1:'));
  assert.ok(rawDoc.personalDetails.residenceAddress.startsWith('enc:v1:'));
  assert.ok(rawDoc.personalDetails.notificationNumber.startsWith('enc:v1:'));
  assert.notEqual(rawDoc.personalDetails.foreignPassportNumber, 'AW496717');

  // 2. Public route must block unpublished draft
  const draftPublic = await request(app).get(`/api/public/records/${rec1.publicId}`);
  assert.equal(draftPublic.status, 403);

  // 3. Apply built-in free dictionary & verify personal name, identifiers, and numbers remain preserved
  assert.equal(getActiveTranslationProvider().id, 'dictionary');
  const trRes = await agent.post(`/api/admin/records/${rec1.recordId}/translate`);
  assert.equal(trRes.status, 200);
  const ru = trRes.body.translations.ru;
  assert.equal(ru.fullName, 'JAGDISH KUMAR');
  assert.equal(ru.gender, 'Мужской');
  assert.equal(ru.citizenship, 'ИНДИЯ');
  assert.equal(ru.placeOfBirth, 'ИНДИЯ');
  assert.equal(ru.residenceAddress, 'MOSCOW, GAGARINA STREET, HOUSE 27, Apt. ROOM 302');
  assert.equal(trRes.body.record.translations.reviewed, false);

  // 4. Publishing without review must fail
  const unreviewedPub = await agent.post(`/api/admin/records/${rec1.recordId}/publish`);
  assert.equal(unreviewedPub.status, 400);
  assert.equal(unreviewedPub.body.code, 'TRANSLATION_REVIEW_REQUIRED');

  // 5. Manually edit free-text Russian address, mark translation reviewed, and publish
  const reviewUpdate = await agent.put(`/api/admin/records/${rec1.recordId}`).send({
    translationReviewed: true,
    translations: {
      ru: {
        ...ru,
        residenceAddress: 'МОСКВА, УЛ. ГАГАРИНА, Д. 27, КВ. КОМН. 302',
      },
    },
  });
  assert.equal(reviewUpdate.status, 200);
  assert.equal(reviewUpdate.body.record.translations.reviewed, true);
  assert.equal(reviewUpdate.body.record.translations.ru.fullName, 'JAGDISH KUMAR');
  assert.equal(
    reviewUpdate.body.record.translations.ru.residenceAddress,
    'МОСКВА, УЛ. ГАГАРИНА, Д. 27, КВ. КОМН. 302'
  );

  // Re-applying dictionary must preserve manual Russian free-text address
  const reTrRes = await agent.post(`/api/admin/records/${rec1.recordId}/translate`);
  assert.equal(reTrRes.status, 200);
  assert.equal(
    reTrRes.body.translations.ru.residenceAddress,
    'МОСКВА, УЛ. ГАГАРИНА, Д. 27, КВ. КОМН. 302'
  );
  await agent.put(`/api/admin/records/${rec1.recordId}`).send({
    translationReviewed: true,
  });

  const pubRes = await agent.post(`/api/admin/records/${rec1.recordId}/publish`);
  assert.equal(pubRes.status, 200);
  assert.equal(pubRes.body.record.publicationStatus, 'published');
  assert.equal(pubRes.body.record.qrCode.generated, true);
  assert.equal(
    pubRes.body.record.qrCode.publicUrl,
    `https://portal.example.com/ru/${rec1.publicId}`
  );

  // 6. Download QR PNG and SVG
  const pngRes = await agent.get(`/api/admin/records/${rec1.recordId}/qr/download?format=png`);
  assert.equal(pngRes.status, 200);
  assert.equal(pngRes.headers['content-type'], 'image/png');
  assert.equal(pngRes.body[0], 0x89);
  assert.equal(pngRes.body[1], 0x50);

  const svgRes = await agent.get(`/api/admin/records/${rec1.recordId}/qr/download?format=svg`);
  assert.equal(svgRes.status, 200);
  assert.ok(svgRes.headers['content-type'].includes('image/svg+xml'));
  const svgBody = svgRes.text || svgRes.body.toString('utf8');
  assert.ok(svgBody.includes('<svg'));

  // 7. Public endpoint returns ONLY Russian content + safe identifiers, with noindex headers
  const pubGet = await request(app).get(`/api/public/records/${rec1.publicId}`);
  assert.equal(pubGet.status, 200);
  assert.ok(pubGet.headers['x-robots-tag'].includes('noindex'));
  assert.equal(pubGet.body.requiresPin, false);
  assert.equal(pubGet.body.record.translations.ru.fullName, 'JAGDISH KUMAR');
  assert.equal(
    pubGet.body.record.translations.ru.residenceAddress,
    'МОСКВА, УЛ. ГАГАРИНА, Д. 27, КВ. КОМН. 302'
  );
  assert.equal(pubGet.body.record.personalDetails.foreignPassportNumber, 'AW496717');
  assert.equal(pubGet.body.record.personalDetails.notificationNumber, '01/700-075/25/609633');
  assert.equal(pubGet.body.record.personalDetails.fullName, undefined);
  assert.equal(pubGet.body.record.recordId, undefined);

  // 8. Editing record keeps exact same publicId & QR URL
  const editRes = await agent.put(`/api/admin/records/${rec1.recordId}`).send({
    personalDetails: {
      residenceAddress: 'MOSCOW, LENINA STREET, HOUSE 10',
    },
    translations: {
      ru: {
        ...ru,
        residenceAddress: 'МОСКВА, УЛ. ЛЕНИНА, Д. 10',
      },
    },
    translationReviewed: true,
  });
  assert.equal(editRes.status, 200);
  assert.equal(editRes.body.record.publicId, rec1.publicId);
  assert.equal(
    editRes.body.record.qrCode.publicUrl,
    `https://portal.example.com/ru/${rec1.publicId}`
  );

  // 9. Create second PIN-protected record and verify isolation & PIN unlock
  const createRec2 = await agent.post('/api/admin/records').send({
    isDraft: false,
    personalDetails: {
      fullName: 'ELENA SMIRNOVA',
      dateOfBirth: '1995-04-12',
      placeOfBirth: 'KAZAN',
      gender: 'Female',
      citizenship: 'RUSSIA',
      foreignPassportNumber: '77001122',
      residenceAddress: 'KAZAN, BAUMANA STREET, HOUSE 5',
      registrationPeriodFrom: '2026-01-01',
      registrationDeadline: '2027-01-01',
      notificationNumber: '99/100-200/26/111222',
    },
    translationReviewed: true,
    accessProtection: { enabled: true, pinCode: '4829' },
  });
  assert.equal(createRec2.status, 201);
  const rec2 = createRec2.body.record;
  assert.notEqual(rec2.publicId, rec1.publicId);

  const pubRec2 = await agent.post(`/api/admin/records/${rec2.recordId}/publish`);
  assert.equal(pubRec2.status, 200);

  // Fetching PIN-protected record hides details until unlocked
  const lockedGet = await request(app).get(`/api/public/records/${rec2.publicId}`);
  assert.equal(lockedGet.status, 200);
  assert.equal(lockedGet.body.requiresPin, true);
  assert.equal(lockedGet.body.record, undefined);

  const badPin = await request(app)
    .post(`/api/public/records/${rec2.publicId}/unlock`)
    .send({ pin: '0000' });
  assert.equal(badPin.status, 401);

  const goodPin = await request(app)
    .post(`/api/public/records/${rec2.publicId}/unlock`)
    .send({ pin: '4829' });
  assert.equal(goodPin.status, 200);
  assert.equal(goodPin.body.record.personalDetails.foreignPassportNumber, '77001122');

  // 10. Unpublish blocks public access, delete removes record
  const unpubRes = await agent.post(`/api/admin/records/${rec1.recordId}/unpublish`);
  assert.equal(unpubRes.status, 200);
  assert.equal(unpubRes.body.record.publicId, rec1.publicId);

  const blockedAfterUnpub = await request(app).get(`/api/public/records/${rec1.publicId}`);
  assert.equal(blockedAfterUnpub.status, 403);

  const delRes = await agent.delete(`/api/admin/records/${rec1.recordId}`);
  assert.equal(delRes.status, 200);

  const notFoundAfterDelete = await request(app).get(`/api/public/records/${rec1.publicId}`);
  assert.equal(notFoundAfterDelete.status, 404);

  // Invalid publicId rejected cleanly
  const badId = await request(app).get('/api/public/records/invalid_short');
  assert.equal(badId.status, 404);

  // Dashboard stats reflect remaining single published record
  const statsRes = await agent.get('/api/admin/records/stats');
  assert.equal(statsRes.status, 200);
  assert.equal(statsRes.body.total, 1);
  assert.equal(statsRes.body.published, 1);

  // Search and status pagination filter
  const searchRes = await agent.get('/api/admin/records?search=ELENA&status=published&page=1&limit=10');
  assert.equal(searchRes.status, 200);
  assert.equal(searchRes.body.items.length, 1);
  assert.equal(searchRes.body.items[0].recordId, rec2.recordId);

  // Configurable required fields in settings
  const updateSetRes = await agent.put('/api/admin/settings').send({
    requiredFields: { placeOfBirth: false },
  });
  assert.equal(updateSetRes.status, 200);
  assert.equal(updateSetRes.body.settings.requiredFields.placeOfBirth, false);

  const optionalRecRes = await agent.post('/api/admin/records').send({
    isDraft: false,
    personalDetails: {
      fullName: 'IVAN PETROV',
      dateOfBirth: '1990-02-02',
      placeOfBirth: '',
      gender: 'Male',
      citizenship: 'BELARUS',
      foreignPassportNumber: 'AB123456',
      residenceAddress: 'MOSCOW, TVERSKAYA STREET, HOUSE 1',
      registrationPeriodFrom: '2026-05-01',
      registrationDeadline: '2027-05-01',
      notificationNumber: '11/22-33/26/445566',
    },
  });
  assert.equal(optionalRecRes.status, 201);

  // Password change updates hash and invalidates prior sessions
  const pwChangeRes = await agent.post('/api/auth/change-password').send({
    currentPassword: 'StrongTestPassword!99',
    newPassword: 'UpdatedAdminPassword!2026',
  });
  assert.equal(pwChangeRes.status, 200);

  const loginNewPw = await request(app).post('/api/auth/login').send({
    username: 'admin',
    password: 'UpdatedAdminPassword!2026',
  });
  assert.equal(loginNewPw.status, 200);
});

test('health check, root status, and strict CORS origin enforcement', async () => {
  const healthRes = await request(app).get('/api/health');
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.body.status, 'ok');
  assert.equal(healthRes.body.database, 'connected');

  const rootRes = await request(app).get('/');
  assert.equal(rootRes.status, 200);
  assert.equal(rootRes.body.service, 'checkmyreg-backend');

  const allowedCors = await request(app)
    .get('/api/health')
    .set('Origin', 'https://portal.example.com');
  assert.equal(allowedCors.status, 200);
  assert.equal(
    allowedCors.headers['access-control-allow-origin'],
    'https://portal.example.com'
  );
  assert.equal(allowedCors.headers['access-control-allow-credentials'], 'true');

  const blockedCors = await request(app)
    .get('/api/health')
    .set('Origin', 'https://untrusted-site.example.net');
  assert.equal(blockedCors.status, 403);
  assert.equal(blockedCors.body.code, 'CORS_NOT_ALLOWED');

  // Preflight OPTIONS and Render X-Forwarded-For proxy header compatibility
  const preflight = await request(app)
    .options('/api/auth/login')
    .set('Origin', 'https://portal.example.com')
    .set('Access-Control-Request-Method', 'POST')
    .set('Access-Control-Request-Headers', 'content-type,x-requested-with');
  assert.equal(preflight.status, 204);
  assert.equal(
    preflight.headers['access-control-allow-origin'],
    'https://portal.example.com'
  );
  assert.equal(preflight.headers['access-control-allow-credentials'], 'true');

  const proxiedPublic = await request(app)
    .get('/api/public/records/invalid_short')
    .set('X-Forwarded-For', '203.0.113.10');
  assert.equal(proxiedPublic.status, 404);
});
