// 独立单击判定（Feed 合规：不识别双击/连击/拖拽/长按/滑动，抬手确认）与矩形几何工具。
export function singleTap(maxMs = 500, slop = 20) {
  let down = null;
  function cancel() {
    down = null;
  }
  function handle(type, p, e, target) {
    if (type === 'pointerdown') {
      down = target ? { id: e.pointerId, start: e.timeStamp, p, target } : null;
      return null;
    }
    if (!down || e.pointerId !== down.id) return null;
    const valid = (e.timeStamp - down.start) <= maxMs && Math.hypot(p.x - down.p.x, p.y - down.p.y) <= slop;
    const matched = type === 'pointerup' && valid && target === down.target ? down.target : null;
    if (!valid || type !== 'pointermove') cancel();
    return matched;
  }
  return { cancel, handle };
}

export function inside(p, r) {
  if (!p || !r) return false;
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

export function overlaps(a, b) {
  return Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-6 &&
    Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1e-6;
}

export function rectInsideBox(r, box) {
  return r.x >= box.left - 1e-6 &&
    r.y >= box.top - 1e-6 &&
    r.x + r.w <= box.right + 1e-6 &&
    r.y + r.h <= box.bottom + 1e-6;
}
