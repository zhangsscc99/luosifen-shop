// Shared drawing primitives. Local coordinates keep the same art usable on tickets,
// the worktop and the small Feed demonstration.
export const THEME = {
  bgTop: '#fbf3e4',
  ink: '#2d1b10',
  inkSoft: '#6d503c',
};

export function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function drawBackdrop(ctx, canvas) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#4c2128';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

export function drawText(ctx, font, text, x, y, size, color = THEME.ink, align = 'center', maxWidth) {
  ctx.fillStyle = color;
  ctx.font = 'bold ' + Math.round(size) + 'px ' + font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (maxWidth) ctx.fillText(String(text), x, y, maxWidth);
  else ctx.fillText(String(text), x, y);
}

export function local(c, x, y, sx = 1, sy = sx, angle = 0) {
  c.save();
  c.translate(x, y);
  if (angle) c.rotate(angle);
  c.scale(sx, sy);
  c.lineJoin = c.lineCap = 'round';
}

export function gradient(c, x, y, dx, dy, ...colors) {
  const g = c.createLinearGradient(x, y, x + dx, y + dy);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function paint(c, fill, stroke, width) {
  if (fill) {
    // Reset opacity before a gradient following translucent shadows on native 2D.
    if (typeof fill !== 'string') c.fillStyle = '#ffffff';
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.lineWidth = width;
    c.strokeStyle = stroke;
    c.stroke();
  }
}

export function oval(c, x, y, rx, ry, fill, stroke, width = 2, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  paint(c, fill, stroke, width);
}

export function box(c, x, y, w, h, radius, fill, stroke, width = 2) {
  roundRect(c, x, y, w, h, radius);
  paint(c, fill, stroke, width);
}

// A segment with one/two/three coordinate pairs is a line/quadratic/cubic.
export function path(c, fill, stroke, width, start, ...segments) {
  c.beginPath();
  c.moveTo(...start);
  for (const a of segments) {
    if (a.length === 2) c.lineTo(...a);
    else if (a.length === 4) c.quadraticCurveTo(...a);
    else c.bezierCurveTo(...a);
  }
  if (fill) c.closePath();
  paint(c, fill, stroke, width);
}

export function line(c, color, width, ...points) {
  path(c, null, color, width, ...points);
}

export function lettering(c, font, str, x, y, size, color, edge, maxWidth) {
  c.font = 'bold ' + Math.round(size) + 'px ' + font;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = Math.max(3, size * .21);
  c.strokeStyle = edge;
  c.strokeText(str, x, y, maxWidth);
  drawText(c, font, str, x, y, size, color, 'center', maxWidth);
}

export function shadow(c, x, y, rx, ry) {
  oval(c, x + 3, y + 3, rx, ry, 'rgba(72,26,25,.21)');
  oval(c, x, y, rx * .87, ry * .91, 'rgba(58,19,20,.35)');
}
