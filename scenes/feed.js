// Feed 页（按需加载）。按 container.md 的 Feed 规范：
//   - 只用点按：单击、连续点击。拖动、滑动、长按都不用（玩家上下滑是翻到下一条）
//   - 点一下马上有反馈（分数、波纹），不弹窗、不出 Toast、不展开面板
//   - 按钮和文字都在 app.box 里（安全区避开宿主的互动列和跳转按钮）；背景铺满全屏
//   - 进详情页用宿主的跳转按钮，互动内容不放「进入详情」按钮

const TAP_SLOP = 22; // 手指移动超过这么多（逻辑像素）就不算点按，兼顾高刷屏滚指与上下滑翻页
const TAP_TIME = 750; // 按住超过这么久（毫秒）就不算点按，避免真机跨进程排队拉长误判
const MAX_RIPPLES = 12; // 限制波纹数量上限，避免高频连点或暂停恢复期间无界累积
const PRESS_RIPPLE_DURATION = 0.24;
const HIT_RIPPLE_DURATION = 0.45;

export function createScene() {
  let app = null;
  let press = null; // 正在按的手指和按下时命中的靶标
  let ripples = [];
  let pulse = 0;
  let cachedBox = null;
  let cachedMetrics = null;

  function metrics() {
    const box = app.box;
    if (cachedBox === box && cachedMetrics) return cachedMetrics;
    const width = box.right - box.left;
    const height = box.bottom - box.top;
    const k = Math.min(1, width / 440, height / 640); // 安全区小时文字和靶标一起缩
    const r = Math.max(60, Math.min(110 * k, width / 3));
    const cx = (box.left + box.right) / 2;
    cachedBox = box;
    cachedMetrics = { box, cx, width, height, k, target: { x: cx, y: box.top + height * 0.6, r } };
    return cachedMetrics;
  }

  function hitTarget(p, target) {
    return Math.hypot(p.x - target.x, p.y - target.y) <= target.r;
  }

  function pushRipple(x, y, kind) {
    if (ripples.length >= MAX_RIPPLES) ripples.shift();
    ripples.push({ x, y, t: 0, kind });
  }

  return {
    mount(hostApp) {
      app = hostApp;
      press = null;
      ripples.length = 0;
      pulse = 0;
      cachedBox = null;
      cachedMetrics = null;
    },

    // 切走时清掉进行中的触点与动画对象
    unmount() {
      press = null;
      ripples.length = 0;
      pulse = 0;
      cachedBox = null;
      cachedMetrics = null;
      app = null;
    },

    onLayout(sizeChanged) {
      if (sizeChanged) press = null;
      cachedBox = null;
      cachedMetrics = null;
    },

    cancelPress() {
      press = null;
    },

    update(dt) {
      if (pulse > 0) pulse = Math.max(0, pulse - dt * 4.5);
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.t += dt;
        const duration = rp.kind === 'press' ? PRESS_RIPPLE_DURATION : HIT_RIPPLE_DURATION;
        if (rp.t >= duration) ripples.splice(i, 1);
      }
      return pulse > 0 || ripples.length > 0;
    },

    // 只认点按：按下瞬间（~22ms）立刻给按压高亮和轻波纹，确认抬起且未滑动再 +1、震动并扩散命中波纹，
    // 这样上下滑翻页触发 pointermove/pointercancel 时不会误计分、误震动或劫持 Feed 翻页。
    onPointer(type, p, e) {
      if (!app) return;
      if (type === 'pointerdown') {
        if (app.box && (!press || e.timeStamp - press.time > TAP_TIME)) {
          const { target } = metrics();
          if (hitTarget(p, target)) {
            press = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, moved: false, target };
            pushRipple(target.x, target.y, 'press');
            app.invalidate();
          }
        }
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP) {
        press.moved = true;
        app.invalidate();
      }
      // 安全区可在按下和抬手之间更新，抬手仍按按下时的命中范围确认。
      if (type === 'pointerup' && !press.moved && e.timeStamp - press.time <= TAP_TIME && hitTarget(p, press.target)) {
        app.store.addScore(1);
        pulse = 1;
        if (app.box) {
          const { target } = metrics();
          pushRipple(target.x, target.y, 'hit');
        }
        app.vibrate();
      }
      if (type === 'pointerup' || type === 'pointercancel') {
        press = null;
        app.invalidate();
      }
    },

    render(ctx) {
      if (!app) return;
      // 背景铺满全屏：用四段不透明色带替代每帧 createLinearGradient，
      // 既避免安卓 Krypton 跨帧缓存渐变失效导致的残影，也避免每帧创建原生渐变对象加重 GC。
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const cw = app.canvas.width;
      const ch = app.canvas.height;
      const y1 = Math.floor(ch * 0.25);
      const y2 = Math.floor(ch * 0.5);
      const y3 = Math.floor(ch * 0.75);
      ctx.fillStyle = '#101218';
      ctx.fillRect(0, 0, cw, y1);
      ctx.fillStyle = '#13161f';
      ctx.fillRect(0, y1, cw, y2 - y1);
      ctx.fillStyle = '#151a25';
      ctx.fillRect(0, y2, cw, y3 - y2);
      ctx.fillStyle = '#181e2c';
      ctx.fillRect(0, y3, cw, ch - y3);
      if (!app.box) return;

      // 按钮和文字在 box 里（设计坐标 720×1560）
      const { box, cx, width, height, k, target } = metrics();
      const font = app.font;
      app.applyDesignTransform(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = '#ffffff';
      ctx.font = 50 * k + 'px ' + font;
      ctx.fillText(app.title, cx, box.top + height * 0.1, width);
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = 30 * k + 'px ' + font;
      ctx.fillText('点中间的圆 +1（最高 ' + app.store.best + '）', cx, box.top + height * 0.2, width);

      for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        const isPress = rp.kind === 'press';
        const duration = isPress ? PRESS_RIPPLE_DURATION : HIT_RIPPLE_DURATION;
        const progress = Math.min(1, rp.t / duration);
        const alpha = (isPress ? 0.55 : 1) * (1 - progress);
        ctx.strokeStyle = 'rgba(37, 244, 238, ' + alpha.toFixed(2) + ')';
        ctx.lineWidth = (isPress ? 4 : 6) * (1 - progress) + 1;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, target.r + progress * (isPress ? 34 : 60) * k, 0, Math.PI * 2);
        ctx.stroke();
      }

      const pressed = Boolean(press && !press.moved);
      const r = target.r * (pressed ? 0.91 : 1 + pulse * 0.07);
      ctx.fillStyle = pressed ? 'rgba(37, 244, 238, 0.36)' : 'rgba(37, 244, 238, 0.14)';
      ctx.beginPath();
      ctx.arc(target.x, target.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pressed ? '#7efbf7' : '#25f4ee';
      ctx.lineWidth = pressed ? 9 : 6;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 88 * k + 'px ' + font;
      ctx.fillText(String(app.store.score), target.x, target.y, target.r * 1.8);
    },
  };
}
