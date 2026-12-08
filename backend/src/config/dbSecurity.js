// TLS / login options for every MySQL connection (the app pool and the setup scripts).
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

/**
 * - DB_SSL=true (TiDB Cloud): verified TLS.
 * - DB_SSL=false: MySQL 8's default login (caching_sha2_password) needs the server's RSA key when
 *   there is no TLS, and mysql2 refuses to fetch it unless allowed. Fetching it is only safe when
 *   nobody can sit between us and the server, so it is allowed for a database on this machine only.
 */
function connectionSecurity({ host, ssl }) {
  if (ssl) return { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } };
  return { allowPublicKeyRetrieval: LOCAL_HOSTS.has(host) };
}

module.exports = { connectionSecurity };
