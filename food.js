// Ingredient studies, about 100 × 76 local units. The same silhouettes recur
// on the order, on porcelain, and floating in the soup.
import { local, line, oval, path, box, gradient, shadow } from './renderer.js';

const ink = '#592b26';
const cream = '#fff5c7';

function scatter(c, n, draw) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4;
    const d = Math.sqrt(i / n);
    local(c, 39 * Math.sin(a) * d, 28 * Math.cos(a) * d, 1, 1, Math.sin(i * 5) * 1.18);
    draw(i);
    c.restore();
  }
}

function leaf(c, i) {
  local(c, 0, 26, .95, .96, (i - 2) * .44);
  path(c, gradient(c, -10, -55, 23, 32, '#cef343', '#68b321', '#208344'), '#21552b', 2,
    [0, 4], [-3, -16, -27, -24, -17, -41], [-22, -57, -7, -69, 5, -63],
    [18, -65, 24, -50, 17, -39], [24, -20, 5, -26, 0, 4]);
  line(c, '#ddf27d', 6, [0, 3], [-3, -12, 1, -32]);
  line(c, '#f7ffae', 2, [0, -23], [-5, -38, 3, -55]);
  line(c, '#d0ed70', 2, [-10, -45], [0, -36], [10, -48]);
  c.restore();
}

function foot(c) {
  path(c, gradient(c, -16, -21, 28, 35, '#ffcd6b', '#e87b2a', '#b03b15'), '#732514', 3,
    [-10, 36], [-14, 24, -8, 13, -16, 3], [-35, -18, -35, -33, -25, -30],
    [-19, -30, -11, -13, -8, -13], [-5, -19, -14, -42, -3, -42],
    [8, -46, 4, -14, 9, -14], [12, -15, 19, -38, 26, -31],
    [34, -28, 24, -9, 13, 2], [6, 10, 13, 29, 7, 37], [2, 41, -7, 40, -10, 36]);
  for (const a of [-.74, 0, .74]) {
    local(c, 0, 2, 1, 1, a);
    line(c, '#ffb54e', 7, [-1, -3], [-3, -19, -1, -33]);
    for (const y of [-25, -18, -10]) line(c, '#af411a', 2, [-5, y], [0, y + 2, 4, y]);
    line(c, '#fff093', 2.5, [-4, -30], [-3, -34]);
    c.restore();
  }
  line(c, '#ffbb4c', 4, [-5, 6], [-1, 18, -5, 31]);
}

export function food(c, id, x, y, size) {
  local(c, x, y, size / 100);
  switch (id) {
    case 'suansun':
      for (let i = 0; i < 13; i++) {
        local(c, 14 * Math.sin(i * 4), (i - 6) * 4, 1, 1, Math.cos(i * 2) * .54);
        path(c, i % 3 ? '#ffe778' : '#ffc94d', '#b97924', 1.7,
          [-34, -4], [27, -6], [34, 2], [-31, 6]);
        line(c, cream, 3, [-30, -2], [24, -4]);
        line(c, '#e6a233', 1, [-28, 2], [21, 0]);
        c.restore();
      }
      break;
    case 'muer':
      scatter(c, 7, () => {
        path(c, '#211a2b', '#381e1e', 2, [-19, 6], [-27, -9, -13, -23, -5, -13],
          [7, -20, 21, -10, 20, 2], [9, 8, 14, 19, -3, 14], [-19, 20, -13, 6, -19, 6]);
        line(c, '#916259', 4, [-15, 2], [-15, -16, -3, -5], [16, -14, 11, 1]);
        line(c, '#554052', 4, [-9, 8], [-1, -4, 4, 7]);
        line(c, '#e2b194', 2, [3, -7], [9, -9, 11, -6]);
      });
      break;
    case 'fuzhu':
      for (let i = 0; i < 5; i++) {
        local(c, [-20, 13, 30, -24, 4][i], [-12, -17, 6, 15, 13][i], 1, 1, i % 2 ? -.83 : .58);
        box(c, -20, -11, 41, 22, 6, gradient(c, 0, -11, 0, 22, '#f6b02f', '#ffdf74', '#e07b16'), '#a0551a');
        for (let j = -16; j < 14; j += 6) {
          line(c, '#ffd764', 3, [j, -8], [j + 4, -2, j, 6]);
          line(c, '#fff4ad', 2, [j, -7], [j + 1, -4]);
        }
        oval(c, 17, 0, 7, 10, '#da771c', '#a64c16');
        oval(c, 17, 0, 4, 7, '#a7551b', '#ffdd76', 3);
        c.restore();
      }
      break;
    case 'huasheng':
      scatter(c, 17, i => {
        oval(c, 0, 1, 12, 8.5, i % 4 ? '#b53919' : '#ffbf58', '#77281b', 1.8);
        oval(c, -2, -1, 9, 6, i % 4 ? '#eb6731' : '#ffdf8d');
        oval(c, -4, -4, 4, 1.8, '#ffe6aa');
        line(c, '#8f311b', 1.5, [1, -7], [-1, -5, 1, -3]);
      });
      break;
    case 'suandoujiao':
      scatter(c, 23, i => {
        box(c, -8, -6, 16, 13, 3, i % 3 ? '#91a82a' : '#c4c62d', '#566216', 1.8);
        line(c, '#edee73', 2, [-6, -3], [2, -3]);
        oval(c, 6, 0, 4, 6, '#e6e06a', '#56731e', 1.5);
        oval(c, 6, 0, 1.5, 3, '#899421');
      });
      break;
    case 'luosirou':
      scatter(c, 10, () => {
        oval(c, -2, 2, 15, 11, '#4d2d28', '#33191f', 2);
        path(c, '#cf8441', '#63311c', 2, [-12, 1], [-11, -13, 10, -16, 12, -4],
          [19, 8, -4, 15, -5, 3], [-2, -6, 4, 6, 5, -3], [4, -8, -6, -4, -12, 1]);
        line(c, '#ffdc8d', 3, [-5, -7], [0, -10, 5, -8]);
        oval(c, -7, 6, 3, 2, '#e5ab68');
      });
      break;
    case 'zhujiao':
      for (const [dx, dy, a] of [[-19, -10, -.45], [20, -10, .6], [-1, 15, -.2]]) {
        local(c, dx, dy, 1, 1, a);
        path(c, gradient(c, 0, -20, 0, 41, '#ffa563', '#bf411b', '#76231b'), ink, 2.5,
          [-25, 3], [-31, -22, 0, -30, 19, -13], [31, -5, 25, 12, 13, 14],
          [4, 25, -25, 18, -25, 3]);
        path(c, '#ffb575', '#8d311e', 2, [-22, -2], [-18, -23, 8, -22, 17, -8],
          [23, 8, -15, 13, -22, -2]);
        oval(c, 2, -6, 11, 8, '#fff0c6', '#c86f38');
        oval(c, 1, -6, 5, 4, '#ce7650');
        line(c, '#ffbd80', 3, [-18, 8], [-13, 12, -6, 12]);
        c.restore();
      }
      break;
    case 'yazhang':
      local(c, -19, 0, .84, .86, -.47);
      foot(c);
      c.restore();
      local(c, 15, 2, .88, .95, .37);
      foot(c);
      c.restore();
      break;
    case 'qingcai':
      for (const i of [0, 4, 1, 3, 2]) leaf(c, i);
      break;
    case 'ludan':
      for (const s of [-1, 1]) {
        local(c, s * 19, s * 5, 1, 1, s * .59);
        oval(c, 0, 2, 24, 33, '#994222', '#68291c');
        oval(c, 0, -2, 22, 29, '#ffefbf', '#db8b4c', 3);
        oval(c, 0, 2, 15, 16, '#ff9716', '#e36810');
        oval(c, -2, -1, 12, 12, '#ffc321');
        oval(c, -6, -5, 5, 3, '#ffed88');
        c.restore();
      }
      break;
    case 'cong':
      scatter(c, 22, i => {
        oval(c, 0, 2, 8, 6, '#458c2b', '#236b33', 3);
        oval(c, 0, -1, 7, 5, '#276e2d', i % 2 ? '#9ae646' : '#d7f377', 4);
      });
      break;
    case 'xiangcai':
      for (let i = 0; i < 7; i++) {
        local(c, 0, 16, 1, 1, i * .67 - 2);
        const y = -30 - (i % 2) * 11;
        line(c, '#378338', 5, [2, 9], [0, y]);
        line(c, '#b6ea4a', 2, [1, 9], [0, y]);
        path(c, i % 2 ? '#1eaa55' : '#5acd3f', '#12673f', 2, [0, y + 13],
          [-25, y + 6, -20, y - 14, -7, y - 8], [-8, y - 26, 8, y - 22, 7, y - 9],
          [26, y - 12, 20, y + 7, 0, y + 13]);
        line(c, '#bdea52', 2, [-8, y], [0, y + 8], [2, y - 10]);
        c.restore();
      }
      break;
    case 'chili':
      oval(c, 0, 0, 48, 33, '#b60c13', '#ff7314', 4);
      scatter(c, 32, i => {
        oval(c, 0, 0, 6, 4, i % 3 ? '#ed3110' : '#861019');
        oval(c, -3, -3, 3, 1.6, i % 3 ? '#ff8a22' : cream);
      });
      line(c, '#fff0a7', 3, [-40, -6], [-37, -21, -18, -24]);
      break;
  }
  c.restore();
}

export function porcelain(c, x, y, d, rim = '#297b9b') {
  local(c, x, y, d / 100);
  shadow(c, 0, 10, 49, 33);
  oval(c, 0, 8, 48, 35, gradient(c, -48, 0, 96, 0, '#91b1be', '#fffbea', '#c9e0e5', '#8194ad'), ink);
  oval(c, 0, 0, 49, 36, '#fff6de', ink);
  oval(c, 0, 0, 46, 33, '#fffdf3', rim, 2);
  oval(c, 0, 1, 41, 29, gradient(c, 0, -26, 0, 57, '#b3bcc6', '#f8e7ce', '#ffffff'), '#d1ad8e', 1);
  c.restore();
}

export function noodles(c, x, y, d) {
  local(c, x, y, d / 100);
  for (let i = 0; i < 14; i++) {
    const theta = i * 2.4;
    const dx = Math.cos(theta) * 16;
    const dy = Math.sin(theta) * 11;
    oval(c, dx, dy, 28, 15, null, '#bb733b', 6, Math.sin(i) * .55);
    oval(c, dx, dy - 1, 28, 15, null, i % 3 ? '#fffadd' : '#ffdfa2', 4, Math.sin(i) * .55);
  }
  c.restore();
}
