// Creates an RSA key pair for RS256 session tokens and stores it in .env.local.
// Usage: npm run keys:generate            (keeps existing keys)
//        npm run keys:generate -- --force (replaces them; signs everyone out)
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const file = '.env.local';
const force = process.argv.includes('--force');
let env = existsSync(file) ? readFileSync(file, 'utf8') : '';

if (/^JWT_PRIVATE_KEY=/m.test(env) && !force) {
  console.log('JWT keys already exist in .env.local. Use --force to replace them.');
  process.exit(0);
}

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const oneLine = (key) => `"${key.trim().replace(/\r?\n/g, '\\n')}"`;

env = env.replace(/^JWT_(PRIVATE|PUBLIC)_KEY=.*\r?\n?/gm, '');
if (env && !env.endsWith('\n')) env += '\n';
env += `JWT_PRIVATE_KEY=${oneLine(privateKey)}\nJWT_PUBLIC_KEY=${oneLine(publicKey)}\n`;
writeFileSync(file, env);
console.log('Wrote a new RS256 key pair to .env.local (JWT_PRIVATE_KEY, JWT_PUBLIC_KEY).');
