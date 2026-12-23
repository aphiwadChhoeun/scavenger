// The lost objects sealed inside rare stones, in the same order as GEMS.
//
// Each is a flat drawing on a 256 px square, used by the crystal shader as a
// mask: red says where the object is, and green how bright the metal is.
const TAU = Math.PI * 2;
const NONE = '#000';
const DARK = 'rgb(255, 20, 0)';
const METAL = 'rgb(255, 130, 0)';
const LIGHT = 'rgb(255, 255, 0)';

function shape(ctx, points, fill = METAL) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

function oval(ctx, x, y, rx, ry = rx, fill = METAL, turn = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
  ctx.fill();
}

/** A curve through quadratic pairs: [x, y], then [controlX, controlY, x, y]... */
function curve(ctx, [start, ...rest], width, color = METAL) {
  ctx.beginPath();
  ctx.moveTo(...start);
  for (const step of rest) ctx.quadraticCurveTo(...step);
  if (width) {
    ctx.lineWidth = width;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.fill();
  }
}

function hoop(ctx, x, y, r, width, color = METAL) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function bell(ctx) {
  hoop(ctx, 128, 36, 16, 11);
  oval(ctx, 128, 218, 20, 20, LIGHT);
  curve(ctx, [[128, 50], [182, 52, 188, 118], [192, 168, 226, 192], [226, 206, 214, 206], [128, 206, 42, 206], [30, 206, 30, 192], [64, 168, 68, 118], [74, 52, 128, 50]]);
  curve(ctx, [[54, 180], [128, 194, 202, 180]], 8, DARK);
  curve(ctx, [[96, 84], [86, 104, 86, 142]], 11, LIGHT);
}

function moth(ctx) {
  for (const side of [-1, 1]) {
    const x = (v) => 128 + side * v;
    curve(ctx, [[x(6), 100], [x(50), 30, x(116), 36], [x(124), 100, x(62), 142], [x(30), 146, x(6), 132]]);
    curve(ctx, [[x(6), 126], [x(60), 134, x(82), 176], [x(74), 226, x(38), 208], [x(14), 180, x(6), 150]]);
    oval(ctx, x(70), 84, 17, 17, DARK);
    oval(ctx, x(70), 84, 8, 8, LIGHT);
    oval(ctx, x(48), 176, 10, 10, DARK);
    curve(ctx, [[x(4), 74], [x(10), 40, x(34), 20]], 7);
  }
  oval(ctx, 128, 132, 14, 58, LIGHT);
  oval(ctx, 128, 78, 15, 15, LIGHT);
}

function anchor(ctx) {
  hoop(ctx, 128, 40, 19, 13);
  curve(ctx, [[128, 60], [128, 140, 128, 222]], 22);
  curve(ctx, [[74, 88], [128, 88, 182, 88]], 18, LIGHT);
  curve(ctx, [[36, 150], [46, 220, 128, 224], [210, 220, 220, 150]], 22);
  shape(ctx, [[36, 118], [8, 172], [70, 166]], LIGHT);
  shape(ctx, [[220, 118], [186, 166], [248, 172]], LIGHT);
}

function key(ctx) {
  oval(ctx, 128, 66, 56, 52);
  oval(ctx, 128, 66, 31, 27, NONE);
  shape(ctx, [[114, 112], [142, 112], [142, 244], [114, 244]]);
  shape(ctx, [[104, 118], [152, 118], [152, 134], [104, 134]], LIGHT);
  shape(ctx, [[142, 180], [190, 180], [190, 200], [142, 200]]);
  shape(ctx, [[142, 216], [200, 216], [200, 240], [142, 240]]);
}

function seedling(ctx) {
  curve(ctx, [[128, 212], [118, 160, 128, 108]], 15);
  curve(ctx, [[128, 116], [112, 34, 18, 44], [30, 126, 128, 116]]);
  curve(ctx, [[128, 116], [144, 34, 238, 44], [226, 126, 128, 116]]);
  curve(ctx, [[120, 108], [84, 72, 46, 60]], 6, DARK);
  curve(ctx, [[136, 108], [172, 72, 210, 60]], 6, DARK);
  curve(ctx, [[62, 218], [128, 172, 194, 218], [128, 244, 62, 218]], 0, LIGHT);
}

function ring(ctx) {
  hoop(ctx, 128, 158, 70, 21);
  curve(ctx, [[74, 128], [92, 96, 128, 92]], 6, LIGHT);
  shape(ctx, [[96, 22], [160, 22], [184, 50], [128, 104], [72, 50]], LIGHT);
  curve(ctx, [[76, 50], [128, 50, 180, 50]], 5, DARK);
  curve(ctx, [[106, 50], [116, 78, 128, 100], [140, 78, 150, 50]], 5, DARK);
}

function pocketWatch(ctx) {
  hoop(ctx, 128, 28, 17, 10);
  shape(ctx, [[114, 42], [142, 42], [142, 66], [114, 66]]);
  oval(ctx, 128, 150, 92, 92);
  oval(ctx, 128, 150, 74, 74, LIGHT);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const [inner, width] = i % 3 ? [60, 5] : [52, 9];
    const [x, y] = [Math.cos(a), Math.sin(a)];
    const end = [128 + x * 67, 150 + y * 67];
    curve(ctx, [[128 + x * inner, 150 + y * inner], [...end, ...end]], width, DARK);
  }
  curve(ctx, [[128, 150], [128, 125, 128, 100]], 9, DARK);
  curve(ctx, [[128, 150], [146, 160, 164, 170]], 9, DARK);
  oval(ctx, 128, 150, 9, 9, DARK);
}

function mask(ctx) {
  curve(ctx, [[128, 26], [206, 22, 226, 54], [232, 170, 128, 238], [24, 170, 30, 54], [50, 22, 128, 26]]);
  for (const side of [-1, 1]) {
    const x = (v) => 128 + side * v;
    curve(ctx, [[x(20), 106], [x(46), 72, x(78), 92], [x(56), 124, x(20), 106]], 0, NONE);
    curve(ctx, [[x(16), 82], [x(46), 50, x(84), 70]], 8, LIGHT);
  }
  curve(ctx, [[128, 98], [118, 130, 112, 142], [128, 152, 144, 142]], 7, LIGHT);
  curve(ctx, [[82, 160], [128, 186, 174, 160], [128, 222, 82, 160]], 0, NONE);
}

function gear(ctx) {
  const teeth = 10;
  const points = [];
  for (let i = 0; i < teeth; i++) {
    for (const [turn, r] of [[-0.3, 88], [-0.19, 116], [0.19, 116], [0.3, 88]]) {
      const a = ((i + turn) / teeth) * TAU;
      points.push([128 + Math.cos(a) * r, 128 + Math.sin(a) * r]);
    }
  }
  shape(ctx, points);
  oval(ctx, 128, 128, 66, 66, NONE);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    const x = Math.cos(a) * 72, y = Math.sin(a) * 72;
    curve(ctx, [[128 - x, 128 - y], [128, 128, 128 + x, 128 + y]], 17);
  }
  oval(ctx, 128, 128, 28, 28, LIGHT);
  oval(ctx, 128, 128, 11, 11, NONE);
}

function lantern(ctx) {
  curve(ctx, [[74, 82], [74, 14, 128, 14], [182, 14, 182, 82]], 9);
  shape(ctx, [[106, 46], [150, 46], [190, 86], [66, 86]]);
  shape(ctx, [[76, 86], [180, 86], [188, 206], [68, 206]], DARK);
  curve(ctx, [[128, 108], [168, 158, 150, 184], [128, 206, 106, 184], [88, 158, 128, 108]], 0, LIGHT);
  for (const x of [74, 182]) curve(ctx, [[x, 86], [x, 140, x, 206]], 11);
  shape(ctx, [[54, 204], [202, 204], [212, 236], [44, 236]]);
}

/** `size` is half the object's height in gem radii, `at` its centre, `tilt` its resting angle. */
const object = (name, draw, { size = 0.46, at = [0, 0, 0], tilt = [0, 0] } = {}) => ({ name, draw, size, at, tilt });

export const OBJECTS = [
  object('A bell', bell, { size: 0.5 }),
  object('A moth', moth),
  object('An anchor', anchor),
  object('A key', key, { size: 0.5 }),
  object('A seedling', seedling, { size: 0.48, at: [0, -0.12, 0] }),
  object('A ring', ring),
  object('A pocket watch', pocketWatch),
  object('A mask', mask, { size: 0.4, at: [0, -0.3, 0] }),
  object('A gear', gear),
  object('A lantern', lantern, { size: 0.5, at: [0, -0.12, 0] }),
];
