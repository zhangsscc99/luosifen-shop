// 2D 平涂手绘食材图标（局部 100×76 坐标，用于配料碟、点单卡与砂锅内堆叠）。
// 风格：平涂色块 + 2 阶手绘明暗 + 干净暖深棕描边，禁止 3D 渲染/金属反射。
import { local, line, oval, path, box, shadow } from './renderer.js';

const ink = '#45231f';
const cream = '#fff8dc';

function scatter(c, n, draw) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4;
    const d = Math.sqrt(i / n);
    local(c, 37 * Math.sin(a) * d, 26 * Math.cos(a) * d, 1, 1, Math.sin(i * 5) * 1.15);
    draw(i);
    c.restore();
  }
}

function leaf(c, i) {
  local(c, 0, 26, 0.95, 0.96, (i - 2) * 0.44);
  // 2D 平涂青菜叶：鲜绿底 + 平涂暗面 + 浅绿叶脉
  path(c, '#58b947', '#265c2b', 2.4,
    [0, 4], [-3, -16, -27, -24, -17, -41], [-22, -57, -7, -69, 5, -63],
    [18, -65, 24, -50, 17, -39], [24, -20, 5, -26, 0, 4]);
  path(c, '#3f9937', null, 0,
    [2, 1], [15, -18, 20, -39, 14, -54], [6, -34, 4, -14, 2, 1]);
  line(c, '#d7f382', 5, [0, 2], [-2, -14, 1, -34]);
  line(c, '#effea8', 2.2, [0, -24], [-4, -40, 2, -56]);
  line(c, '#c4ea6a', 2, [-9, -44], [0, -36], [10, -47]);
  c.restore();
}

function foot(c) {
  // 2D 平涂卤鸭掌：琥珀酱色平涂 + 深棕暗边 + 手绘关节纹
  path(c, '#df843b', '#6d2a18', 2.8,
    [-10, 36], [-14, 24, -8, 13, -16, 3], [-35, -18, -35, -33, -25, -30],
    [-19, -30, -11, -13, -8, -13], [-5, -19, -14, -42, -3, -42],
    [8, -46, 4, -14, 9, -14], [12, -15, 19, -38, 26, -31],
    [34, -28, 24, -9, 13, 2], [6, 10, 13, 29, 7, 37], [2, 41, -7, 40, -10, 36]);
  path(c, '#b95823', null, 0,
    [0, 36], [9, 26, 6, 10, 12, 0], [24, -14, 25, -26, 18, -24],
    [10, -6, 2, 14, 0, 36]);
  for (const a of [-0.74, 0, 0.74]) {
    local(c, 0, 2, 1, 1, a);
    line(c, '#f9ba60', 5.5, [-1, -4], [-2, -19, -1, -32]);
    for (const y of [-24, -17, -10]) line(c, '#963b1b', 2, [-4, y], [0, y + 2, 4, y]);
    c.restore();
  }
  line(c, '#ffd68a', 3.5, [-6, 6], [-3, 18, -5, 30]);
}

export function food(c, id, x, y, size) {
  local(c, x, y, size / 100);
  switch (id) {
    case 'suansun':
      for (let i = 0; i < 13; i++) {
        local(c, 13 * Math.sin(i * 4), (i - 6) * 3.8, 1, 1, Math.cos(i * 2) * 0.52);
        path(c, i % 3 ? '#f7dc74' : '#edc252', '#9d6822', 2,
          [-33, -4], [26, -6], [33, 2], [-30, 6]);
        line(c, cream, 2.8, [-28, -2], [22, -4]);
        c.restore();
      }
      break;
    case 'muer':
      scatter(c, 7, () => {
        path(c, '#3a2d36', '#23161b', 2.4, [-19, 6], [-27, -9, -13, -23, -5, -13],
          [7, -20, 21, -10, 20, 2], [9, 8, 14, 19, -3, 14], [-19, 20, -13, 6, -19, 6]);
        line(c, '#8c6964', 3.5, [-14, 2], [-14, -14, -3, -5], [14, -12, 10, 1]);
        line(c, '#c9a693', 2, [2, -8], [8, -10, 10, -7]);
      });
      break;
    case 'fuzhu':
      for (let i = 0; i < 5; i++) {
        local(c, [-20, 13, 29, -23, 4][i], [-12, -17, 6, 15, 13][i], 1, 1, i % 2 ? -0.8 : 0.56);
        box(c, -20, -11, 40, 22, 6, '#f6c858', '#8f4d1a', 2.3);
        box(c, -18, 2, 36, 7, 3, '#df9a2c');
        for (let j = -14; j < 12; j += 7) {
          line(c, '#fff2ad', 2.4, [j, -7], [j + 3, -2, j, 4]);
        }
        oval(c, 16, 0, 6.5, 9.5, '#d27c23', '#8f4d1a', 2);
        oval(c, 16, 0, 3.5, 6, '#a55218');
        c.restore();
      }
      break;
    case 'huasheng':
      scatter(c, 16, (i) => {
        oval(c, 0, 1, 12, 8.5, i % 4 ? '#c9502b' : '#f2b955', '#6f2918', 2);
        oval(c, -2, -1.5, 7.5, 4.5, i % 4 ? '#e87846' : '#fadd88');
        oval(c, -4, -3.5, 3.2, 1.6, '#fff0be');
      });
      break;
    case 'suandoujiao':
      scatter(c, 22, (i) => {
        box(c, -8, -6, 16, 13, 3.5, i % 3 ? '#8ea832' : '#b7bd36', '#4d5d18', 2);
        line(c, '#e6ec83', 2.2, [-5, -3], [2, -3]);
        oval(c, 6, 0, 3.8, 5.5, '#dfe077', '#4d5d18', 1.6);
      });
      break;
    case 'luosirou':
      scatter(c, 9, () => {
        oval(c, -1, 2, 14.5, 10.5, '#59362d', '#2e1918', 2.2);
        path(c, '#c97e42', '#5b2c19', 2.2, [-12, 1], [-11, -13, 10, -16, 12, -4],
          [18, 7, -4, 14, -5, 3], [-2, -6, 4, 5, 5, -3], [4, -8, -6, -4, -12, 1]);
        line(c, '#f8d386', 2.8, [-5, -7], [0, -10, 5, -8]);
      });
      break;
    case 'zhujiao':
      for (const [dx, dy, a] of [[-19, -10, -0.45], [20, -10, 0.58], [-1, 14, -0.18]]) {
        local(c, dx, dy, 1, 1, a);
        path(c, '#d66634', ink, 2.6,
          [-25, 3], [-30, -21, 0, -29, 19, -13], [30, -5, 24, 12, 13, 14],
          [4, 24, -24, 17, -25, 3]);
        path(c, '#9f3b1e', null, 0,
          [-20, 10], [-2, 20, 20, 14, 24, 2], [10, 8, -12, 10, -20, 10]);
        path(c, '#f5a96b', '#87331c', 2, [-21, -2], [-17, -21, 8, -20, 16, -7],
          [21, 7, -14, 12, -21, -2]);
        oval(c, 2, -6, 10.5, 7.5, '#fff0c9', '#b86333', 2);
        oval(c, 1, -6, 4.5, 3.5, '#c6704b');
        c.restore();
      }
      break;
    case 'yazhang':
      local(c, -18, 0, 0.84, 0.86, -0.47);
      foot(c);
      c.restore();
      local(c, 15, 2, 0.88, 0.94, 0.37);
      foot(c);
      c.restore();
      break;
    case 'qingcai':
      for (const i of [0, 4, 1, 3, 2]) leaf(c, i);
      break;
    case 'ludan':
      for (const s of [-1, 1]) {
        local(c, s * 19, s * 5, 1, 1, s * 0.58);
        oval(c, 0, 2, 24, 33, '#9a4925', '#582518', 2.6);
        oval(c, 0, -2, 21.5, 28.5, '#fff2c9', '#c87c42', 2.8);
        oval(c, 0, 2, 14.5, 15.5, '#f28b1d', '#c95b12', 2);
        oval(c, -2, -1, 10.5, 10.5, '#ffbe2b');
        oval(c, -6, -5, 4.5, 2.8, '#fff29c');
        c.restore();
      }
      break;
    case 'cong':
      scatter(c, 21, (i) => {
        oval(c, 0, 2, 8, 6, '#3e862b', '#1e5b2b', 2.4);
        oval(c, 0, -1, 6.5, 4.5, '#2b6f2d', i % 2 ? '#98e04b' : '#d2f078', 3.4);
      });
      break;
    case 'xiangcai':
      for (let i = 0; i < 7; i++) {
        local(c, 0, 16, 1, 1, i * 0.67 - 2);
        const y = -30 - (i % 2) * 11;
        line(c, '#347c35', 4.6, [2, 9], [0, y]);
        line(c, '#a8e350', 2, [1, 9], [0, y]);
        path(c, i % 2 ? '#2aa356' : '#58c444', '#185e38', 2.2, [0, y + 13],
          [-24, y + 6, -19, y - 14, -7, y - 8], [-8, y - 25, 8, y - 21, 7, y - 9],
          [25, y - 12, 19, y + 7, 0, y + 13]);
        c.restore();
      }
      break;
    case 'chili':
      oval(c, 0, 0, 47, 32, '#c81c1a', '#7c1714', 2.8);
      oval(c, 0, -2, 42, 27, '#e2351a');
      scatter(c, 28, (i) => {
        oval(c, 0, 0, 6, 4, i % 3 ? '#f4511e' : '#8b1416');
        oval(c, -2.5, -2.2, 2.8, 1.5, i % 3 ? '#ff9d2e' : cream);
      });
      line(c, '#ffeaa0', 3.2, [-36, -6], [-32, -19, -15, -22]);
      break;
  }
  c.restore();
}

// 2D 平涂手绘白瓷小碟（平涂暖白 + 单层内凹阴影 + 干净色彩边线，无金属渐变）
export function porcelain(c, x, y, d, rim = '#2c7798') {
  local(c, x, y, d / 100);
  shadow(c, 0, 10, 48, 32);
  oval(c, 0, 7, 48, 34, '#d9cdb5', ink, 2.6);
  oval(c, 0, 0, 49, 36, '#fff9ec', ink, 2.6);
  oval(c, 0, 0, 45, 32.5, '#fffdf5', rim, 2.6);
  oval(c, 0, 2, 39, 27, '#efe2ca', null, 0);
  oval(c, -2, 0, 36, 24.5, '#fffaf0', '#d8be9b', 1.4);
  c.restore();
}

export function noodles(c, x, y, d) {
  local(c, x, y, d / 100);
  for (let i = 0; i < 13; i++) {
    const theta = i * 2.4;
    const dx = Math.cos(theta) * 15;
    const dy = Math.sin(theta) * 10;
    oval(c, dx, dy, 27, 14, null, '#b8763e', 5.5, Math.sin(i) * 0.55);
    oval(c, dx, dy - 1, 27, 14, null, i % 3 ? '#fff9dc' : '#fce3aa', 3.6, Math.sin(i) * 0.55);
  }
  c.restore();
}
