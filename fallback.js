// Canvas 2D fallback. Dimensions are in grid spacings until projection.
const PI = Math.PI, TURN = 2 * PI;
const pcbTop = -1.52, pcbBottom = -1.63;
const clamp = value => Math.min(1, Math.max(0, value));
const color = (r, g, b, a = 1) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;

function stops(gradient, ...colors) {
  colors.forEach((c, i) => gradient.addColorStop(i / (colors.length - 1), c));
  return gradient;
}

// These paths are reused when the LED colors change.
const outline = [];
for (let corner = 0; corner < 4; corner++) {
  for (let i = 0; i <= 5; i++) {
    const a = (corner + i / 5) * PI * .5;
    outline.push([(corner === 0 || corner === 3 ? 1.30 : -1.30) + .09 * Math.cos(a),
      (corner < 2 ? 1.30 : -1.30) + .09 * Math.sin(a)]);
  }
}

export function canvasRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let project, rgb, halo;
  const layers = [];
  // The glow varies slowly across pixels. A reduced-resolution additive pass
  // avoids shading several million overlapping translucent pixels each frame.
  const bloom = canvas.ownerDocument?.createElement('canvas');
  const glowCtx = bloom?.getContext('2d') || ctx;

  function path(points, closed = true) {
    ctx.beginPath();
    for (const p of points) ctx.lineTo(p.x, p.y);
    if (closed) ctx.closePath();
  }
  function fill(brush) {
    ctx.fillStyle = brush;
    ctx.fill();
  }
  function stroke(brush, width) {
    ctx.strokeStyle = brush;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function oval(x, y, rx, ry, brush, angle = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, TURN);
    fill(brush);
  }
  function gradient(x, y, radius, ...colors) {
    return stops(ctx.createRadialGradient(x, y, 0, x, y, radius), ...colors);
  }
  function line(x, y, u, v, ...colors) {
    return stops(ctx.createLinearGradient(x, y, u, v), ...colors);
  }
  function lightAt(id, strength = 1, ambient = 0, opacity = 1) {
    return color(rgb[id] * strength + ambient, rgb[id + 1] * strength + ambient,
      rgb[id + 2] * strength + ambient, opacity);
  }

  // Reflected light stretches along the viewing direction on the brushed board.
  function reflection(p, id, width, height, strength) {
    const rx = p.scale * width, ry = p.scale * height;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, lightAt(id, 1, 0, strength));
    g.addColorStop(.42, lightAt(id, 1, 0, strength * .36));
    g.addColorStop(1, lightAt(id, 1, 0, 0));
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  // A disk on the PCB is an ellipse in screen space. Use the two projected
  // basis vectors to orient crossing slots and contacts as the view rotates.
  function component(x, z, screw) {
    const radius = screw ? .078 : .048;
    const y = pcbTop + (screw ? .04 : .015);
    const p = project(x, y, z), u = project(x + radius, y, z), v = project(x, y, z + radius);
    const edge = project(x, pcbTop, z);
    const r = p.scale * radius;
    oval(edge.x, edge.y + .09 * r, r * 1.18, r * .47, '#000914cc');
    oval((edge.x + p.x) / 2, (edge.y + p.y) / 2, r, .46 * r + (edge.y - p.y) / 2,
      line(p.x - r, 0, p.x + r, 0, '#313241', '#848a98', '#4e525e', '#151728'));
    ctx.save();
    ctx.transform(u.x - p.x, u.y - p.y, v.x - p.x, v.y - p.y, p.x, p.y);
    oval(0, 0, 1, 1, line(-.8, -.8, 1, 1, '#f1f3f3', '#798596', '#e6f2ff', '#5d697e'));
    stroke('#121722', .13);
    if (screw) {
      ctx.rotate(.42 + x - z);
      ctx.beginPath();
      ctx.moveTo(-.54, 0); ctx.lineTo(.54, 0);
      ctx.moveTo(0, -.54); ctx.lineTo(0, .54);
      stroke('#303544', .26);
      stroke('#070916', .15);
    } else {
      oval(0, 0, .72, .72, '#433e44');
      oval(0, 0, .57, .57, gradient(-.2, -.2, .8, '#fff', '#92adba', '#414756'));
    }
    ctx.restore();
  }

  function chips() {
    for (const x of [-.5, .5]) {
      for (const row of [-1, 1]) {
        for (let i = 0; i < 8; i++) {
          const u = x + (i - 3.5) * .038;
          const p = project(u, pcbTop + .008, 1.02 + row * .118);
          const q = project(u, pcbTop + .022, 1.02 + row * .06);
          path([p, q], false);
          stroke(line(p.x, p.y, q.x, q.y, '#585d68', '#b1c4de', '#313743'), p.scale * .014);
        }
      }
      for (const height of [.02, .045]) {
        path([[-1,-1], [1,-1], [1,1], [-1,1]].map(([d, e]) =>
          project(x + d * .155, pcbTop + height, 1.02 + e * .076)));
        fill(height < .04 ? '#040611' : '#131623');
        stroke('#505768', .7);
      }
      const pin = project(x - .115, pcbTop + .045, 1.0);
      oval(pin.x, pin.y, .012 * pin.scale, .006 * pin.scale, '#6a7185');
    }
  }

  function board() {
    const center = project(0, pcbTop, 0), s = center.scale;
    const top = outline.map(([x, z]) => project(x, pcbTop, z));
    const bottom = outline.map(([x, z]) => project(x, pcbBottom, z));
    const cx = center.x, cy = center.y;
    // Diffuse pools of light on the surface below the circuit.
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) {
      reflection(project(i % 3 - 1, -2.02, Math.floor(i / 3) - 1), 3 * i,
        .57, .49, .04 + halo * .36);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.save();
    path(outline.map(([x, z]) => project(x, -1.68, z)));
    ctx.shadowBlur = s * .12;
    ctx.shadowColor = '#000';
    fill('#000a');
    ctx.restore();

    // Draw only the front-facing side walls. Back-facing walls are hidden.
    path(bottom);
    fill('#070914');
    for (let i = 0; i < top.length; i++) {
      const j = (i + 1) % top.length;
      if (top[j].x > top[i].x) continue;
      path([top[i], top[j], bottom[j], bottom[i]]);
      const side = line(top[i].x, top[i].y, top[i].x + .045 * s, bottom[i].y,
        '#272837', '#0b0d17', '#05050b');
      fill(side);
      stroke(side, .8);
    }
    path(top);
    fill(line(cx - s, cy - s, cx + s, cy + s, '#1c2533', '#10151f', '#1a1624', '#090b11'));
    stroke('#82899f99', s * .006);
    ctx.save();
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) {
      const x = i % 3 - 1, z = Math.floor(i / 3) - 1;
      const p = project(x, pcbTop, z);
      reflection(p, 3 * i, .66, .44, .26);
      reflection(project(x, pcbTop - .088, z), 3 * i, .139, .44, .52);
    }
    // Route each pair of through-hole pads around the neighboring column.
    const via = (x, z) => project(x, pcbTop, z);
    for (const r of [1.29, 1.32]) {
      const a = 1.09;
      path([via(-a,-r), via(a,-r), via(r,-a), via(r,a), via(a,r), via(-a,r),
        via(-r,a), via(-r,-a)]);
      stroke('#42445595', .0038 * s);
    }
    for (let row = -1; row <= 1; row++) {
      for (let column = -1; column <= 1; column++) {
        const x = column, z = row;
        for (const d of [-1, 1]) {
          const endX = x + .215 * d;
          const endZ = z + (row === 1 ? .17 : .69) * d;
          const v = via(endX, endZ);
          path([via(x + .06 * d, z), via(x + .13 * d, z),
            via(endX, z + .085 * d), v], false);
          stroke('#596a8799', Math.max(.55, .004 * s));
          oval(v.x, v.y, s * .018, s * .009, '#93b7d4a1');
        }
      }
      path([via(-1.13, row - .21), via(-.77, row - .21),
        via(-.66, row - .1), via(.58, row - .1), via(.69, row - .21),
        via(1.08, row - .21)], false);
      stroke('#64799985', Math.max(.5, .004 * s));
    }
    ctx.restore();
    chips();
    for (const x of [-1.235, 1.235])
      for (const z of [-1.235, 1.235]) component(x, z, true);
    for (let z = -1; z <= 1; z++)
      for (let x = -1; x <= 1; x++)
        for (const d of [-.06, .06]) component(x + d, z, false);
  }

  function wire(a, b, id) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < .05) return;
    const r = Math.max(.63, (a.scale + b.scale) * .0044);
    const nx = -dy * r / len, ny = dx * r / len;
    const metal = line(a.x - nx, a.y - ny, a.x + nx, a.y + ny,
      '#283344', lightAt(id, .42, 96), '#f1f6ff', lightAt(id, .24, 52), '#161b2c');
    path([a, b], false);
    stroke(metal, 2 * r);
  }

  function joint(p, id) {
    const r = p.scale * .03;
    oval(p.x, p.y, r, r * .88, gradient(p.x - .35 * r, p.y - .31 * r, r * 1.4,
      '#fff', lightAt(id, .28, 126), '#333b51', '#8c98a3'));
  }

  function lens(p, up, id) {
    const r = p.scale * .142;
    const dx = p.x - up.x, dy = p.y - up.y;
    const length = Math.hypot(dx, dy);
    const cosine = clamp(length / (.02 * p.scale));
    const sine = Math.sqrt(1 - cosine * cosine);
    const dome = -.055 / .142 * cosine, base = .118 / .142 * cosine;
    const foot = .166 / .142 * cosine;
    const intensity = Math.max(rgb[id], rgb[id + 1], rgb[id + 2]) / 255;
    const glass = (strength, ambient, alpha = 1) => color(
      rgb[id] * strength + ambient * .92, rgb[id + 1] * strength + ambient,
      rgb[id + 2] * strength + ambient + 13 * (1 - intensity), alpha);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(-dx, dy));
    ctx.scale(r, r);

    // Cast epoxy flange with a darker stripe between the two molded edges.
    const lip = .161 / .142;
    ctx.beginPath();
    ctx.ellipse(0, base, lip, lip * sine, 0, PI, TURN);
    ctx.ellipse(0, foot, lip, lip * sine, 0, 0, PI);
    ctx.closePath();
    fill(line(-lip, 0, lip, 0, glass(.7, 57), glass(.6, 15), glass(1.15, 36),
      glass(.69, 26), glass(.95, 69)));
    stroke(glass(.87, 44 + intensity * 68), .025);
    oval(0, base, lip, lip * sine, glass(.87, 36));
    stroke(glass(1.05, 48 + intensity * 90), .03);

    // The silhouette of an upright cylinder topped with a hemisphere.
    ctx.beginPath();
    ctx.arc(0, dome, 1, PI, TURN);
    ctx.ellipse(0, base, 1, sine, 0, 0, PI);
    ctx.closePath();
    fill(line(-1, 0, 1, 0, glass(.8, 63), glass(1.05, 20),
      glass(.96, 38), glass(1.09, 26), glass(.77, 45)));
    stroke(glass(1, 47 + 60 * intensity), .027);
    ctx.save();
    ctx.clip();
    // The light source sits slightly below the centre of the diffuser.
    const y = .22 * cosine;
    const light = gradient(0, y, 1.49, glass(1, 310 * intensity + 25),
      glass(1.3, 196 * intensity + 26), glass(1.25, 62 * intensity + 23),
      glass(1.15, 8 + 12 * intensity), glass(.87, 13, .25));
    ctx.fillStyle = light;
    ctx.fillRect(-1.01, -1.45, 2.02, 3.4);
    // Edge refraction, a curved softbox reflection and a second rim highlight.
    ctx.fillStyle = line(-1, 0, 1, 0, '#ffffff51', '#ffffff00', '#ffffff00',
      '#ffffff00', '#ffffff38');
    ctx.fillRect(-1.01, -1.45, 2.02, 3.4);
    ctx.beginPath();
    ctx.arc(0, dome + .05, .89, PI * 1.08, PI * 1.57);
    stroke('#ffffff73', .043);
    oval(-.37, dome - .64, .315, .091, color(245, 251, 255, .36 + .42 * intensity), -.4);
    oval(.62, dome - .39, .065, .17, color(250, 251, 255, .32 + .32 * intensity), -.54);
    oval(-.85, .07 + dome, .037, .33, '#ffffff43');
    ctx.restore();
    ctx.restore();
  }

  function draw(view, colors, glow) {
    project = (x, y, z) => view.project(x, y, z);
    rgb = colors;
    halo = glow;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    board();
    layers.length = 0;
    const segment = (a, b, id) => layers.push({ depth: (a.depth + b.depth) / 2, a, b, id });
    for (let i = 0; i < 27; i++) {
      const id = 3 * i, x = i % 3 - 1, z = Math.floor(i / 3) % 3 - 1, y = Math.floor(i / 9) - 1;
      const p = project(x, y, z);
      layers.push({ depth: p.depth, p, up: project(x, y + .02, z), id });
      for (const d of [-1, 1]) {
        const jointA = project(x + d * .06, y - .25, z);
        const bottom = project(x + d * .06, y === -1 ? pcbTop : y - .827, z);
        segment(bottom, jointA, id);
        segment(jointA, project(x + d * .06, y - .136, z), id);
        layers.push({ depth: jointA.depth, p: jointA, id });
        if (Math.abs(x + d) <= 1)
          segment(jointA, project(x + .5 * d, y - .25, z), id);
        if (Math.abs(z + d) <= 1)
          segment(project(x, y - .27, z), project(x, y - .27, z + .5 * d), id);
      }
      segment(project(x - .06, y - .25, z), project(x + .06, y - .25, z), id);
    }
    layers.sort((a, b) => a.depth - b.depth);
    for (const o of layers) {
      if (o.up) lens(o.p, o.up, o.id);
      else if (o.a) wire(o.a, o.b, o.id);
      else joint(o.p, o.id);
    }
    if (halo > 0) {
      if (glowCtx !== ctx) {
        const w = Math.ceil(canvas.width / 3), h = Math.ceil(canvas.height / 3);
        if (bloom.width !== w || bloom.height !== h) {
          bloom.width = w;
          bloom.height = h;
        }
        glowCtx.setTransform(w / canvas.width, 0, 0, h / canvas.height, 0, 0);
        glowCtx.clearRect(0, 0, canvas.width, canvas.height);
      }
      glowCtx.globalCompositeOperation = 'lighter';
      for (const o of layers) {
        if (!o.up) continue;
        const { p, id } = o;
        const r = (.56 + .46 * halo) * p.scale;
        const g = glowCtx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, lightAt(id, 1, 0, .45 * halo));
        g.addColorStop(.16, lightAt(id, 1, 0, .41 * halo));
        g.addColorStop(.27, lightAt(id, 1, 0, .22 * halo));
        g.addColorStop(.52, lightAt(id, 1, 0, .078 * halo));
        g.addColorStop(1, lightAt(id, 1, 0, 0));
        glowCtx.fillStyle = g;
        glowCtx.fillRect(p.x - r, p.y - r, 2 * r, 2 * r);
      }
      if (glowCtx !== ctx) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(bloom, 0, 0, canvas.width, canvas.height);
      }
    }
    ctx.restore();
  }

  return { draw, dispose() { layers.length = 0; } };
}
