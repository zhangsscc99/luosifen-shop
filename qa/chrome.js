// 无头 Chrome CDP 启动封装，零 npm 依赖，供 node --test 端到端断言与截图自查使用。
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

export async function launchChrome(t) {
  const executable = process.env.CHROME_BIN || [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].find(existsSync);
  if (!executable) throw new Error('未找到 Chrome/Chromium，请通过 CHROME_BIN 指定路径');

  const profile = mkdtempSync(join(tmpdir(), 'lsf-chrome-'));
  const child = spawn(executable, [
    '--headless',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-pipe',
    '--user-data-dir=' + profile,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

  const closed = once(child, 'close');
  t.after(async () => {
    child.kill();
    await closed;
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  });

  const input = child.stdio[4].setEncoding('utf8')[Symbol.asyncIterator]();
  let buffer = '';
  let id = 0;
  let sessionId;

  async function send(method, params = {}) {
    child.stdio[3].write(JSON.stringify({ id: ++id, method, params, sessionId }) + '\0');
    for (;;) {
      while (!buffer.includes('\0')) {
        const { value, done } = await input.next();
        if (done) throw new Error('Chrome 提前退出: ' + method);
        buffer += value;
      }
      const end = buffer.indexOf('\0');
      const msg = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      if (msg.id !== id) continue;
      if (msg.error) throw new Error(method + ': ' + msg.error.message);
      return msg.result;
    }
  }

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  sessionId = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  return send;
}
