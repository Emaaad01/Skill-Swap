const { connectionSecurity } = require('../src/config/dbSecurity');

describe('connectionSecurity', () => {
  test('DB_SSL=true → verified TLS, no RSA key fetching', () => {
    const options = connectionSecurity({ host: 'gateway01.eu-central-1.prod.aws.tidbcloud.com', ssl: true });
    expect(options).toEqual({ ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } });
  });

  test.each(['127.0.0.1', 'localhost', '::1'])('local MySQL without TLS (%s) → may fetch the RSA key', (host) => {
    expect(connectionSecurity({ host, ssl: false })).toEqual({ allowPublicKeyRetrieval: true });
  });

  test('remote host without TLS → RSA key fetching stays off', () => {
    expect(connectionSecurity({ host: 'db.example.com', ssl: false })).toEqual({ allowPublicKeyRetrieval: false });
  });
});
