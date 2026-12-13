// 计算安全区内避开 avoidAreas 的最大可用矩形（设计坐标 720×1560）。
const MIN_BOX_W = 400;
const MIN_BOX_H = 680;

function usable(rect) {
  return rect.right - rect.left >= MIN_BOX_W && rect.bottom - rect.top >= MIN_BOX_H;
}

export function safeBox(safe, avoidAreas = [], W = 720, H = 1560) {
  let candidates = [{
    left: Math.max(0, safe.left),
    top: Math.max(0, safe.top),
    right: Math.min(W, safe.right),
    bottom: Math.min(H, safe.bottom),
  }].filter(usable);

  for (const avoid of avoidAreas) {
    candidates = candidates
      .flatMap((r) => {
        const left = Math.max(r.left, avoid.left);
        const top = Math.max(r.top, avoid.top);
        const right = Math.min(r.right, avoid.right);
        const bottom = Math.min(r.bottom, avoid.bottom);
        if (left >= right || top >= bottom) return [r];
        return [
          { left: r.left, top: r.top, right: left, bottom: r.bottom },
          { left: right, top: r.top, right: r.right, bottom: r.bottom },
          { left: r.left, top: r.top, right: r.right, bottom: top },
          { left: r.left, top: bottom, right: r.right, bottom: r.bottom },
        ];
      })
      .filter(usable);
  }

  return candidates.reduce((best, r) => {
    if (!best) return r;
    const area = (r.right - r.left) * (r.bottom - r.top);
    const bestArea = (best.right - best.left) * (best.bottom - best.top);
    return area > bestArea ? r : best;
  }, null);
}
