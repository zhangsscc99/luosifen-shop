import { local, line, oval, path, box, gradient, drawText } from './renderer.js';
import { INGREDIENT_MAP, matchesOrder } from './kitchen.js';
import { food, noodles, porcelain } from './food.js';

const ink = '#442330';
const paper = '#fff5ce';
const looks = [
  // hair, sheen, jacket, trim, skin
  ['#302336', '#714036', '#1d847b', '#9cdcb9', '#ffca90'],
  ['#592535', '#b45738', '#df4242', '#ffac69', '#ffdbad'],
  ['#211f36', '#50445a', '#316394', '#84ceec', '#dc915d'],
  ['#482334', '#965137', '#ed9135', '#ffdb52', '#ffce96'],
  ['#847581', '#f6ebe2', '#8a4285', '#efa5bd', '#ffd1ac'],
  ['#513037', '#a35931', '#5060ad', '#c7a0df', '#ffd5a0'],
  ['#2d2139', '#5a495e', '#288f61', '#cce756', '#f2b782'],
  ['#372335', '#754337', '#a53331', '#ffa544', '#c97b4e'],
];

function headgear(c, kind, hair, shine, trim) {
  if (kind === 0 || kind === 6 || kind === 7) {
    path(c, hair, ink, 3, [-57, 3], [-74, -46, -39, -71, -19, -62],
      [-2, -85, 36, -75, 40, -60], [71, -50, 56, 4, 56, 4],
      [43, 4], [39, -16, 26, -34], [6, -14, -19, -14],
      [-8, -21, -7, -29], [-22, -16, -47, -16], [-44, -3, -48, 8]);
    line(c, shine, 6, [-49, -31], [-25, -33, -9, -52]);
    line(c, shine, 4, [-36, -51], [-24, -48, -19, -53]);
    line(c, shine, 4, [16, -46], [29, -56, 42, -39]);
  } else {
    path(c, hair, ink, 3, [-55, 16], [-74, -20, -47, -85, 0, -67],
      [43, -76, 72, -30, 52, 13], [40, 4, 45, -12],
      [33, -10, 8, -26, 2, -48], [-5, -21, -30, -12, -46, -14],
      [-42, -3, -55, 16]);
    line(c, shine, 5, [-47, -25], [-22, -31, -11, -49]);
    line(c, shine, 4, [14, -50], [22, -34, 40, -30]);
    line(c, '#ffffff56', 3, [-40, -37], [-32, -43]);
  }
  if (kind === 1 || kind === 6) {
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * .4;
      oval(c, -44 + 10 * Math.cos(a), -39 + 10 * Math.sin(a), 9, 7, '#fffbe0', '#cb593d', 1.4, a);
    }
    oval(c, -44, -39, 6, 6, '#ffbc2e', ink);
  }
  if (kind === 3 || kind === 5) {
    const hat = kind === 3 ? '#ffbd22' : trim;
    for (const s of [-1, 1]) oval(c, 38 * s, -68, 17, 18, hat, ink, 3);
    path(c, hat, ink, 3, [-62, -36], [-58, -102, 48, -108, 60, -40], [8, -25, -62, -36]);
    for (const s of [-1, 1]) oval(c, 15 * s, -61, 3, 5, ink);
    oval(c, 0, -53, 9, 5, '#f77b23', ink);
    box(c, -64, -46, 125, 17, 9, '#fff2b0', ink, 3);
  }
}

export function character(c, x, bottom, width, height, index, patience) {
  const kind = index % looks.length;
  const [hair, shine, coat, trim, skin] = looks[kind];
  const angry = patience < .25;
  const worried = patience < .51;
  const granny = kind === 4;
  local(c, x, bottom, width / 150, height / 266);
  // Shoulders, piping, neck and layered collar
  path(c, gradient(c, -52, -70, 96, 30, trim, coat, coat), ink, 4,
    [-64, 0], [-60, -57, -60, -75, -17, -90], [20, -90], [52, -78, 60, -65, 62, 0]);
  path(c, skin, ink, 3, [-18, -110], [19, -110], [18, -74], [0, -56], [-18, -74]);
  for (const s of [-1, 1]) {
    local(c, 0, 0, s, 1);
    path(c, kind % 2 ? '#fff4d3' : trim, ink, 2.5, [0, -57], [20, -83], [36, -73], [26, -45]);
    line(c, '#56243980', 3, [43, -42], [37, -18, 39, -2]);
    if (kind === 1 || kind === 3) {
      oval(c, 53, -110, 18, 26, hair, ink, 3);
      oval(c, 55, -87, 13, 19, hair, ink, 3);
      oval(c, 54, -79, 11, 5, trim, ink);
    }
    c.restore();
  }
  if (kind % 2) {
    for (const s of [-1, 1]) oval(c, s * 11, -54, 13, 10, coat, ink, 2, -.35 * s);
    oval(c, 0, -54, 7, 7, '#ffdf58', ink);
  } else {
    line(c, trim, 4, [0, -56], [0, -2]);
    for (const y of [-42, -20]) oval(c, 1, y, 4, 4, paper, ink);
  }
  for (const s of [-1, 1]) {
    oval(c, s * 42, -7, 18, 13, skin, ink, 3);
    line(c, '#aa553e', 2, [s * 42, -3], [s * 42, 3]);
  }
  // Skull and hair, in a slightly tilted local frame.
  local(c, 0, -151, 1, 1, angry ? -.1 : [.04, -.07, .01, .08][kind % 4]);
  if (kind === 1 || granny) {
    oval(c, -9, -80, 36, 30, hair, ink, 3);
    line(c, shine, 5, [-35, -86], [-24, -107, -5, -103]);
    line(c, coat, 9, [-37, -64], [-11, -76, 21, -68]);
  }
  if (kind === 0 || kind === 2 || kind === 7) {
    path(c, hair, ink, 3, [-28, -65], [-20, -95, 6, -109, 22, -102],
      [4, -96, 10, -80], [32, -103, 53, -80], [35, -84, 34, -61]);
  }
  oval(c, 0, -14, 68, 76, gradient(c, 0, -90, 0, 60, shine, hair), ink, 4);
  for (const s of [-1, 1]) {
    oval(c, 58 * s, 19, 13, 18, skin, ink, 3);
    oval(c, 61 * s, 22, 6, 9, '#e78061');
    if (kind === 1 || granny) oval(c, 61 * s, 35, 6, 7, paper, ink);
  }
  path(c, gradient(c, 0, -33, 0, 111, '#e68458', skin, skin, '#f69b71'), ink, 3.5,
    [-58, -7], [-57, -69, 55, -73, 58, -7], [60, 14], [69, 85, -63, 89, -59, 15]);
  headgear(c, kind, hair, shine, trim);
  for (const s of [-1, 1]) {
    local(c, 0, 0, s, 1);
    oval(c, 39, 33, 14, 7, angry ? '#ef5439' : '#f6726388');
    line(c, '#fff1cb', 2, [38, 31], [40, 29]);
    line(c, ink, 4, [12, angry ? 4 : worried ? -8 : -6], [23, -11, 37, worried ? 0 : -7]);
    if ((granny || kind === 3) && !worried) {
      line(c, ink, 5, [14, 19], [24, 1, 36, 18]);
    } else {
      oval(c, 25, 17, 13, 15, '#fff8e4');
      oval(c, 24, 16, 10, 15, ink);
      oval(c, 24, 24, 7, 5, '#a65324');
      oval(c, 21, 10, 4, 5, '#fff');
      oval(c, 28, 19, 2, 2, '#ffefc1');
      line(c, ink, 3.6, [12, 12], [19, -1, 34, 4], [39, 1]);
    }
    if (kind === 2 || granny) oval(c, 26, 17, 22, 21, '#80cfde25', '#482e37', 3);
    c.restore();
  }
  if (kind === 2 || granny) line(c, ink, 3, [-5, 14], [5, 14]);
  line(c, '#cc7450', 2.5, [-1, 25], [-4, 29, 2, 29]);
  if (kind === 7) oval(c, 0, 38, 26, 8, hair);
  if (worried) {
    line(c, ink, 4, [-12, 46], [0, 34, 13, 46]);
    path(c, '#9cf0ff', '#207299', 2, [-47, -8], [-72, 27, -32, 24, -47, -8]);
  } else if (kind % 3 === 0) {
    line(c, ink, 3.5, [-13, 40], [0, 52, 13, 40]);
  } else {
    path(c, '#e75651', ink, 3, [-13, 39], [0, 42, 13, 39], [7, 61, -8, 58, -13, 39]);
    line(c, '#ffad8b', 3, [-4, 49], [4, 49]);
  }
  c.restore();
  c.restore();
}

function ticket(c, font, r, customer, selected, ready) {
  const ratio = customer ? customer.patience / customer.maxPatience : 1;
  const edge = ready ? '#008e68' : selected ? '#bf351d' : '#895336';
  local(c, r.x + r.w * .774, r.y + r.h - 10, r.w / 178, (r.h - 32) / 248);
  box(c, -38, -237, 81, 241, 12, '#68262155');
  box(c, -40, -242, 80, 242, 10, gradient(c, 0, -242, 0, 242, '#fffcec', '#fff4d8', '#ffe3ac'), edge, 3);
  path(c, '#fff4da', edge, 2, [-39, -74], [-50, -66], [-39, -58]);
  line(c, '#fff4da', 4, [-38, -72], [-38, -60]);
  box(c, -22, -247, 40, 11, 5, edge, '#582826');
  if (!customer) {
    // A paper menu stays visibly distinct from a live, timed order.
    box(c, 29, -226, 5, 206, 2, '#f3be43');
    line(c, '#d59455', 2, [-26, -210], [22, -210]);
    line(c, '#d59455', 2, [-26, -26], [26, -26]);
    porcelain(c, 0, -169, 64);
    noodles(c, 0, -172, 53);
    food(c, 'qingcai', 10, -178, 26);
    food(c, ['zhujiao', 'ludan', 'luosirou', 'huasheng'][r.index], -12, -167, 26);
    for (const [j, v] of [...'点餐中'].entries()) drawText(c, font, v, 0, -116 + j * 31, 25, '#965531');
    c.restore();
    return;
  }
  const { order } = customer;
  box(c, 26, -225, 10, 211, 5, '#9b5327');
  const h = Math.max(2, 207 * ratio);
  box(c, 28, -16 - h, 6, h, 3, ratio < .25 ? '#ff4421' : '#ffda06');
  const x = -6;
  if (ready || selected) box(c, -35, -230, 58, 25, 7, ready ? '#098665' : '#c73b23');
  drawText(c, font, ready ? '出餐' : customer.name, x, -217, 21, ready || selected ? '#fff' : ink, 'center', 55);
  const pair = order.extras.length > 1;
  if (order.extras.length === 0) {
    const y = -172;
    porcelain(c, x, y, 56);
    noodles(c, x, y - 2, 46);
    food(c, 'suansun', x, y - 4, 24);
    drawText(c, font, '招牌原味', x, y + 31, 18, ink, 'center', 57);
  } else {
    for (const [i, id] of order.extras.entries()) {
      const y = pair ? -187 + i * 51 : -172;
      porcelain(c, x, y, pair ? 42 : 56);
      food(c, id, x, y - 2, pair ? 38 : 49);
      drawText(c, font, INGREDIENT_MAP[id].name, x, y + (pair ? 23 : 31), 18, ink, 'center', 57);
    }
  }
  const sy = pair ? -86 : -104;
  for (let i = 0; i < order.spice; i++) {
    const dx = x + (i - (order.spice - 1) / 2) * 18;
    line(c, '#8b4430', 5, [dx, sy], [dx + 8, sy - 14]);
    oval(c, dx, sy, 9, 10, '#e62915', '#882918', 1.5);
    oval(c, dx - 2, sy - 3, 4, 2, '#ffda71');
  }
  drawText(c, font, order.spice + '勺辣', x, sy + 21, 19, '#ad2113');

  order.avoid.forEach((id, i) => {
    const y = -39 + i * 23;
    if (i === 0 && !pair) {
      line(c, '#b72b23', 3, [x - 5, -67], [x + 5, -57]);
      line(c, '#b72b23', 3, [x + 5, -67], [x - 5, -57]);
    }
    drawText(c, font, '不要' + INGREDIENT_MAP[id].name, x, y, 18, '#bb1b19', 'center', 63);
  });
  c.restore();
}

export function queue(c, font, b, state) {
  for (const r of b.customers) {
    const person = state.customers[r.index];
    const index = person ? person.id - 1 : state.nextCustomerId - 1 + r.index - state.customers.length;
    const patience = person ? person.patience / person.maxPatience : 1;
    const ready = person && state.pots.some(p => p.stage === 'boiling' && matchesOrder(p, person.order));
    character(c, r.x + r.w * .292, r.y + r.h, r.w * .652, r.h - 1, index, patience);
    ticket(c, font, r, person, person?.id === state.selectedCustomerId, ready);
  }
}
