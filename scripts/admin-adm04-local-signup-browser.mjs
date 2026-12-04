import { strict as assert } from 'node:assert';
import { spawn, spawnSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bindDemoRelay } from './p6one-demo360-gateway.mjs';
import { docker } from './mfa-production-like-runtime.mjs';

// Auth and mail stay on the internal Docker network. Reuse the allowlisted
// loopback relay for browser requests to this fixture's unprivileged Auth only.
export const signupFrontend = 'http://127.0.0.1:53263';
const apiOrigin = 'http://127.0.0.1:53264';
const authPath = /^\/auth\/v1\/(?:health|signup|token|user|factors(?:\/[0-9a-f-]+\/(?:challenge|verify))?)$/;

function route(raw, method) {
  if (!['GET', 'POST'].includes(method) || !raw?.startsWith('/auth/v1/')) return null;
  const url = new URL(raw, apiOrigin);
  return url.origin === apiOrigin && !url.hash && authPath.test(url.pathname)
    ? 'http://auth:8080' + url.pathname.slice('/auth/v1'.length) + url.search : null;
}

function inside(runner, source, argument) {
  return docker(['exec', '-i', runner, 'node', '--input-type=module', '-'], `(${source})(${JSON.stringify(argument)}).catch(() => {process.exitCode = 1;});`);
}

async function confirmCapturedEmail(email) {
  const { default: assert } = await import('node:assert/strict');
  const inbox = await (await fetch('http://mail:8025/api/v1/messages')).json();
  assert.equal(inbox.total, 1);
  const mail = await (await fetch('http://mail:8025/api/v1/message/' + encodeURIComponent(inbox.messages[0].ID))).json();
  assert.deepEqual(mail.To.map(recipient => recipient.Address), [email]);
  const confirmation = new URL(mail.HTML.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&'));
  assert.equal(confirmation.origin, 'http://auth:8080');
  assert.equal(confirmation.pathname, '/verify');
  assert.equal(confirmation.searchParams.get('type'), 'signup');
  const response = await fetch(confirmation, { redirect: 'manual' });
  assert.ok([302, 303, 307].includes(response.status));
  console.log(response.headers.get('location'));
}

async function totp(secret) {
  const left = 30000 - Date.now() % 30000;
  if (left < 12000) await new Promise(resolve => setTimeout(resolve, left + 300));
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...secret.replace(/=+$/, '')].map(character => alphabet.indexOf(character).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map(byte => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac('sha1', key).update(counter).digest();
  return String((hash.readUInt32BE(hash.at(-1) & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
}

export async function verifySignupInBrowser(runner, destination) {
  const bundle = process.env.P6ONE_QA_PLAYWRIGHT_PATH;
  if (bundle) assert.ok(isAbsolute(bundle));
  const { chromium } = createRequire(import.meta.url)(bundle ?? 'playwright');
  const key = 'sb_publishable_' + randomBytes(24).toString('base64url');
  const relay = await bindDemoRelay({ dbId: runner, key, port: 53264, frontend: signupFrontend, route });
  let next, browser, phase = 'start';
  try {
    const env = { ...process.env, NODE_ENV: 'development', P6ONE_LOCAL_QA: '1',
      P6ONE_MFA_RECOVERY_ENABLED: '0', P6ONE_QA_CONTAINER: '', P6ONE_PRIVATE_DEMO_MODE: '',
      NEXT_PUBLIC_P6ONE_LOCAL_INVITATION_SIGNUP: '1', NEXT_PUBLIC_SUPABASE_URL: apiOrigin,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key, NEXT_PUBLIC_SUPABASE_ANON_KEY: key,
      NEXT_PUBLIC_P6ONE_DEMO_ORIGIN: '', NEXT_TELEMETRY_DISABLED: '1',
    };
    next = spawn(process.execPath, [fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url)),
      'dev', '--webpack', '--hostname', '127.0.0.1', '--port', '53263'], {
      cwd: fileURLToPath(new URL('../', import.meta.url)), env, stdio: 'ignore', windowsHide: true,
    });
    await new Promise((resolve, reject) => { next.once('spawn', resolve); next.once('error', reject); });
    phase = 'loopback readiness';
    const health = await fetch(apiOrigin + '/auth/v1/health', { headers: { apikey: key } });
    assert.equal(health.status, 200);
    for (let attempt = 0; attempt < 75; attempt++) {
      assert.equal(next.exitCode, null);
      try {
        if ((await fetch(signupFrontend + '/login', { signal: AbortSignal.timeout(2000) })).ok) break;
      } catch { /* dev server compiles the login route before responding */ }
      if (attempt === 74) throw Error('Readiness timeout');
      await new Promise(resolve => setTimeout(resolve, 750));
    }

    phase = 'browser signup';
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-sync', '--no-proxy-server'] });
    const page = await browser.newPage({ locale: 'fr-FR' });
    page.setDefaultNavigationTimeout(90000);
    page.setDefaultTimeout(60000);
    await page.route('**/*', request => [signupFrontend, apiOrigin].includes(new URL(request.request().url()).origin)
      ? request.continue() : request.abort());
    await page.goto(signupFrontend + destination);
    const login = new URL(page.url());
    assert.equal(login.pathname, '/login');
    assert.equal(login.searchParams.get('next'), destination);
    await page.getByRole('button', { name: 'Créer mon compte de recette' }).click();
    const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Créer le compte', exact: true }) });
    const email = `adm04-ui-${randomBytes(8).toString('hex')}@p6one.invalid`;
    await form.getByLabel('Adresse e-mail de recette').fill(email);
    await form.getByLabel('Mot de passe').fill(randomBytes(24).toString('base64url'));
    await form.getByRole('button', { name: 'Créer le compte', exact: true }).click();
    await page.getByText('Ouvrez le lien dans le message de confirmation', { exact: false }).waitFor();

    phase = 'captured confirmation link';
    const callback = new URL(inside(runner, confirmCapturedEmail, email));
    assert.equal(callback.origin, signupFrontend);
    assert.equal(callback.pathname, '/auth/callback');
    assert.equal(callback.searchParams.get('intent'), 'invitation-signup');
    assert.equal(callback.searchParams.get('next'), destination);
    assert.ok(callback.searchParams.get('code'));
    phase = 'real callback navigation';
    let callbackRedirect = "unavailable";
    page.on("response", response => {
      const target = new URL(response.url());
      if (target.origin !== signupFrontend || target.pathname !== "/auth/callback") return;
      const location = response.headers().location;
      if (location) callbackRedirect = new URL(location, signupFrontend).origin;
    });
    await page.goto(callback.href, { waitUntil: "domcontentloaded" });
    const landing = new URL(page.url());
    phase = landing.origin !== signupFrontend ? 'callback landing origin (redirect origin ' + callbackRedirect + ' )' : 'callback landing path ' + landing.pathname;
    assert.equal(page.url(), signupFrontend + destination);
    const reference = () => page.request.get(signupFrontend + '/api/auth/invitation-claim', {
      headers: { 'sec-fetch-site': 'same-origin' }, maxRedirects: 0,
    });
    const before = await reference();
    phase = 'AAL1 reference rejection ' + before.status();
    assert.equal(before.status(), 403);
    assert.equal((await before.json()).error, 'MFA_REQUIRED');

    phase = 'MFA enrollment display';
    await page.getByText('Configurer le double facteur', { exact: true }).click();
    await page.getByRole('button', { name: 'Configurer l’authentification multifacteur' }).click();
    const manual = page.locator('details').filter({ has: page.getByText('Afficher la clé de configuration manuelle', { exact: true }) }).last();
    await manual.locator('summary').click();
    const secret = (await manual.locator('code').textContent())?.trim();
    assert.ok(/^[A-Z2-7]{16,128}=*$/.test(secret ?? ''));
    phase = 'TOTP verification and AAL2';
    await page.getByLabel('Code d’authentification').fill(await totp(secret));
    await page.getByRole('button', { name: 'Vérifier et activer' }).click();
    await page.getByText('Niveau courant · AAL2 vérifié', { exact: true }).waitFor();
    phase = 'verified reference';
    await page.getByRole('button', { name: 'Afficher ma référence' }).click();
    const after = await reference();
    assert.equal(after.status(), 200);
    const { userId } = await after.json();
    assert.match(userId, /^[0-9a-f-]{36}$/);
    await page.getByText(userId, { exact: true }).waitFor();
    phase = 'reload after MFA';
    await page.reload({ waitUntil: "domcontentloaded" });
    const refs = new URLSearchParams(destination.split('?')[1]);
    assert.equal(await page.getByLabel('Identifiant de l’organisation').inputValue(), refs.get('organization'));
    assert.equal(await page.getByLabel('Identifiant de l’invitation').inputValue(), refs.get('invitation'));
    assert.equal(await page.getByLabel('Code à usage unique').inputValue(), '');
    console.log('ADM04_LOCAL_AUTH_BROWSER_PASS', JSON.stringify({ mailCaptured: 1, returnAfterConfirmation: true,
      prefillAfterF5: true, invitationCodeInUrl: false, referenceDeniedAtAal1: true, referenceVisibleAtAal2: true,
    }));
  } catch {
    throw new Error('ADM04_LOCAL_AUTH_BROWSER_FAILED phase=' + phase);
  } finally {
    if (browser) await browser.close();
    if (next?.pid && next.exitCode === null) {
      if (process.platform === "win32") spawnSync("taskkill.exe", ["/pid", String(next.pid), "/t", "/f"], { windowsHide: true, stdio: "ignore" });
      else next.kill();
    }
    relay.closeAllConnections();
    await new Promise(resolve => relay.close(resolve));
  }
}
