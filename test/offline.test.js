import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const build = fileURLToPath(new URL('../.douyin-interact-bridge-cli/build/', import.meta.url));

test('业务源码零外链资源（http(s):// 只允许出现在平台 SDK）', () => {
  const files = readdirSync(root, { recursive: true });
  for (const file of files) {
    if (file.startsWith('.git') || file.startsWith('.douyin-interact-bridge-cli') || file.startsWith('docs/') || file.startsWith('test/') || file.startsWith('qa/') || file.startsWith('fonts/')) {
      continue;
    }
    if (!/\.(js|json|html|css)$/.test(file)) continue;
    if (file === 'douyin-interact-bridge-sdk.js') continue;
    const code = readFileSync(join(root, file), 'utf8');
    assert.doesNotMatch(code, /https?:\/\//i, '业务文件含外链 URL: ' + file);
  }
});

test('检查 CLI 生成产物的离线资源与平台入口', { skip: existsSync(build) ? false : '先执行 CLI check 生成产物' }, () => {
  const files = readdirSync(build, { recursive: true });
  for (const file of ['game.js', 'detail/game.js', 'fonts/NotoSansSC-Subset.ttf', 'detail/assets/levels.json']) {
    assert.ok(files.includes(file), '构建产物缺少 ' + file);
  }
  for (const file of files.filter((f) => /\.(js|json|html|css)$/.test(f))) {
    const code = readFileSync(join(build, file), 'utf8');
    if (file === 'game.js') {
      const urls = code.match(/https?:\/\/[a-z0-9.-]+/gi) || [];
      for (const url of urls) {
        assert.ok(['https://game.local', 'https://webcast.amemv.com'].includes(url), '意外的外链: ' + url);
      }
    } else {
      assert.doesNotMatch(code, /https?:\/\//i, '构建产物含外链: ' + file);
    }
  }
});
