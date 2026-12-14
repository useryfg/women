// 用 .cert/ 下的证书启动 HTTPS。
// 支持：.cert/women.pfx（Windows 脚本生成）或 .cert/cert.pem + .cert/key.pem（openssl/mkcert）。
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pfxPath = path.join(root, '.cert', 'women.pfx');
const certPath = path.join(root, '.cert', 'cert.pem');
const keyPath = path.join(root, '.cert', 'key.pem');

const hasEnvTls = process.env.WOMEN_TLS_PFX || (process.env.WOMEN_TLS_CERT && process.env.WOMEN_TLS_KEY);

if (!hasEnvTls) {
  if (existsSync(pfxPath)) {
    process.env.WOMEN_TLS_PFX = pfxPath;
    process.env.WOMEN_TLS_PFX_PASSPHRASE ??= 'women';
  } else if (existsSync(certPath) && existsSync(keyPath)) {
    process.env.WOMEN_TLS_CERT = certPath;
    process.env.WOMEN_TLS_KEY = keyPath;
  } else {
    console.error('');
    console.error('  没有找到证书。');
    console.error('  Windows：先运行  npm run cert');
    console.error('  其他系统：用 openssl / mkcert 生成 .cert/cert.pem 和 .cert/key.pem，见 README。');
    console.error('');
    process.exit(1);
  }
}

await import('../server.js');
