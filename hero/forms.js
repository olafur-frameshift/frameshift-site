// Frameshift's point drawings. Each pose writes to all 4,000 destinations.
// One unit is the side of the drawing, Y points down and Z towards the reader.
function createPointForms(original, count) {
  'use strict';
  const { sin, cos, sqrt, exp, PI, hypot } = Math;
  const tau = 2 * PI;
  const golden = PI * (3 - sqrt(5));
  const sq = x => x * x;
  const smooth = v => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
  const bell = x => exp(-x * x);

  // Keep the original drawings at their exact target coordinates.
  function classic(key) {
    const targets = original[key];
    const x0 = key === 'km' ? 0.772 : 0.78;
    const y0 = key === 'bell' ? 0.558 : 0.5;
    return {
      draw(_, put) {
        for (let i = 0; i < count; i++) {
          const p = targets[i];
          put(i, (p.x - x0) * 2.43, p.y - y0, 0, p.radius * 1.13, 0.785, p.accent ? 1 : 0);
        }
      },
    };
  }

  // Stipple pen. The original line drawings below are absolute M, L and C
  // paths. Flatten once, then distribute grains by arc length and pen weight.
  // Each stroke gets independent width, pressure, colour and depth.
  function stipple(lines, midX, midY, span, rx, ry) {
    const rand = mulberry32(2219562929);
    const strokes = [];
    let total = 0;
    for (const [d, weight = 1, width = 2, radius = 1.33, ink = 0.84, green = 0, relief = 0] of lines) {
      const tokens = d.match(/[MLC]|-?[\d.]+/g);
      let at = 0,
        x = 0,
        y = 0;
      const read = () => Number(tokens[at++]);
      function line(a, b) {
        total += weight * hypot(a - x, b - y);
        strokes.push({ x, y, dx: a - x, dy: b - y, total, width, radius, ink, green, relief });
        x = a;
        y = b;
      }
      while (at < tokens.length) {
        const op = tokens[at++];
        if (op === 'M') {
          x = read();
          y = read();
        } else if (op === 'L') {
          line(read(), read());
        } else if (op === 'C') {
          const x0 = x,
            y0 = y,
            x1 = read(),
            y1 = read(),
            x2 = read(),
            y2 = read(),
            x3 = read(),
            y3 = read();
          const steps = Math.ceil(
            (hypot(x1 - x0, y1 - y0) + hypot(x2 - x1, y2 - y1) + hypot(x3 - x2, y3 - y2)) / 3,
          );
          for (let k = 1; k <= steps; k++) {
            const u = k / steps,
              v = 1 - u;
            line(
              v * v * v * x0 + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u * u * u * x3,
              v * v * v * y0 + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u * u * u * y3,
            );
          }
        } else throw new Error('Unsupported point stroke: ' + op);
      }
    }
    let index = 0;
    return Array.from({ length: count }, (_, i) => {
      const distance = ((i + 0.12 + 0.76 * rand()) * total) / count;
      while (distance > strokes[index].total) index++;
      const p = strokes[index],
        start = index ? strokes[index - 1].total : 0;
      const f = (distance - start) / (p.total - start);
      const scatter = p.width * (rand() < 0.075 ? 2.7 : 1);
      const x = (p.x + p.dx * f + (rand() + rand() - 1) * scatter - midX) / span;
      const y = (p.y + p.dy * f + (rand() + rand() - 1) * scatter - midY) / span;
      const z = 0.14 * sqrt(Math.max(0, 1 - sq(x / rx) - sq(y / ry))) + p.relief;
      return {
        x,
        y,
        z,
        r: p.radius * (0.7 + rand() * 0.58),
        ink: p.ink * (0.72 + 0.33 * rand()),
        green: p.green,
      };
    });
  }

  // A pair of tubes wound around the same diagonal axis. The bases rotate
  // with them, changing apparent length and passing behind the nearer strand.
  function helix() {
    const rand = mulberry32(553830385);
    const steps = 23,
      length = 1.105,
      radius = 0.153;
    const twist = tau * 2.115;
    const bases = steps * 64,
      spine = (count - bases) / 2;
    const marks = Array.from({ length: count }, (_, i) => {
      const side = i < spine ? -1 : 1;
      const a = i * golden,
        k = i - spine * 2,
        pair = Math.floor(k / 64);
      const u = k < 0 ? ((i % spine) + 0.5) / spine : 0.021 + (0.958 * pair) / (steps - 1);
      const b = ((k % 64) + 0.5) / 32 - 1;
      const ridge = k < 0 ? (rand() < 0.86 ? 0.014 : 0.022) : 0.005;
      const across = k < 0 ? side : b + Math.sign(b) * 0.031;
      const green = k < 0 ? (side > 0 ? 0.045 : 0) : [1, 4, 6, 10, 11, 14, 18, 21].includes(pair) ? 1 : 0;
      return {
        u,
        across,
        green,
        rim: k < 0,
        depth: ridge * cos(a),
        offset: ridge * sin(a),
        r: (k < 0 ? 1.57 : 1.24) * (0.73 + rand() * 0.54),
        lum: 0.8 + rand() * 0.2,
      };
    });
    return {
      duration: 3.3,
      draw(age, put) {
        const turn = 0.96 + 0.48 * smooth(age / this.duration);
        const c = 0.672,
          s = 0.7405;
        for (let i = 0; i < count; i++) {
          const p = marks[i];
          const a = turn + p.u * twist;
          const v = (p.u - 0.5) * length + p.offset;
          const d = p.across * radius + p.depth;
          const h = d * cos(a),
            z = d * sin(a);
          const light = 0.64 + z * 1.95;
          put(
            i,
            v * c + h * s,
            -v * s + h * c,
            z,
            p.r * (0.77 + 0.37 * light),
            p.lum * (p.rim ? light + 0.04 : 0.68 + z * 1.2),
            p.green,
          );
        }
      },
    };
  }

  // The two peaks separate during the reveal and hold their final heights.
  function density() {
    const cols = 80,
      rows = count / cols;
    return {
      duration: 3.3,
      draw(age, put) {
        const spread = 0.19 + 0.1 * smooth(age / this.duration);
        const side = 0.03;
        const yaw = 0.5,
          c = cos(yaw),
          s = sin(yaw);
        const pitch = 0.39,
          a = cos(pitch),
          b = sin(pitch);
        for (let i = 0; i < count; i++) {
          const u = (i % cols) / (cols - 1) - 0.5,
            v = (((i / cols) | 0) / (rows - 1) - 0.5) * 0.83;
          const peak1 = exp(-sq((u + spread * 0.82) / 0.176) - sq((v + side) / 0.19));
          const peak2 = exp(-sq((u - spread * 0.78) / 0.154) - sq((v - side) / 0.176));
          const height = 0.45 * peak1 + 0.33 * peak2;
          const px = c * u - s * v,
            pz = s * u + c * v;
          const py = 0.153 - height;
          const light = smooth(height / 0.43);
          const ring = bell((height - 0.176) / 0.019);
          put(
            i,
            px * 0.835,
            (py * a + pz * b) * 1.055,
            pz * a - py * b,
            1.15 + light * 0.38 + ring * 0.2,
            0.47 + pz * 0.33 + 0.33 * light + 0.22 * ring,
            Math.max(ring, light),
          );
        }
      },
    };
  }

  function capsule() {
    const rand = mulberry32(1299947761);
    const capCount = 1510,
      rim = 208,
      radius = 0.165,
      body = 0.258;
    const marks = Array.from({ length: count }, (_, i) => {
      const side = i < capCount ? -1 : 1;
      const j = i % capCount,
        bead = i >= capCount * 2;
      const edge = !bead && j < rim;
      const u = edge ? 0 : (j - rim + 0.5) / (capCount - rim);
      const d = u * (body + radius);
      const a = edge ? (j * tau) / rim : i * golden;
      const length = d > body ? d - body : 0;
      const w = edge ? radius + 0.0015 * (rand() - 0.5) : sqrt(Math.max(0, radius * radius - length * length));
      return {
        side,
        bead,
        edge,
        d,
        w,
        a,
        phase: rand() * tau,
        u: rand() * 2 - 1,
        orbit: rand(),
        r: (edge ? 1.41 : 1.24) * (0.73 + 0.54 * rand()),
      };
    });
    return {
      duration: 8.5,
      draw(age, put) {
        // Let the halves separate once, then keep the contents suspended.
        const open = smooth((age - 3.3) / 5.2);
        const gap = open * 0.119;
        const turn = 0.64,
          c = cos(turn),
          s = sin(turn);
        const tilt = 0.38,
          ct = cos(tilt),
          st = sin(tilt);
        for (let i = 0; i < count; i++) {
          const p = marks[i];
          const angle = p.a + open * 0.4;
          let u, v, z, alpha, green, size;
          if (p.bead) {
            const wind = angle + open * 1.3 * p.u;
            const f = sin(p.phase + open * 1.6);
            u = gap * (0.91 * p.u + 0.17 * f);
            const extent = open * (0.039 + 0.19 * sq(p.orbit));
            v = extent * sin(wind) + 0.012 * f;
            z = extent * cos(wind);
            green = p.orbit < 0.36 ? 1 : 0;
            size = p.r * (1 + 0.57 * p.orbit + 0.09 * f);
            alpha = open * (0.45 + 0.33 * p.orbit + 0.16 * f);
          } else {
            u = p.side * (gap + p.d + 0.003);
            v = p.w * cos(angle);
            z = p.w * sin(angle);
            const edge = 1 - Math.abs(z) / radius;
            alpha = p.edge ? 0.88 : 0.44 + 0.39 * edge + 0.16 * sin(angle);
            size = p.r * (1 + edge * 0.44);
            green = p.side < 0 ? 1 : 0;
            // A narrow circumferential ridge near the join.
            if (p.d > 0.021 && p.d < 0.035) {
              size *= 1.3;
              alpha = 0.93;
            }
          }
          const axis = u * ct - z * st,
            depth = z * ct + u * st;
          put(i, axis * c - v * s, axis * s + v * c, depth, size, alpha, green);
        }
      },
    };
  }

  function brain() {
    const marks = stipple(
      [
        // Lower surface, stem and the close-set leaves of the cerebellum.
        [
          'M217 291 C250 298 254 314 264 331 C276 352 289 351 297 387 L332 377 C329 353 319 329 333 312 M270 288 C284 325 304 305 314 363',
          1.16,
          2.4,
          1.45,
          0.78,
          0,
          -0.09,
        ],
        [
          'M294 293 C288 307 298 319 311 323 C322 347 370 345 391 331 C422 323 441 305 435 278 L427 263',
          1.52,
          2.5,
          1.59,
          0.86,
          0,
          -0.072,
        ],
        [
          'M306 298 C332 328 424 299 429 279 M307 305 C333 330 408 310 427 293 M320 318 C353 335 396 315 419 305 M329 327 C355 342 382 323 402 320 M319 295 C335 311 397 296 414 278 M344 300 C366 298 392 287 398 277 M348 313 L362 333 M392 296 L405 311',
          0.74,
          1.8,
          1.11,
          0.72,
          0,
          -0.071,
        ],
        // One continuous, irregular silhouette, frontal pole on the left.
        [
          'M134 240 C125 237 116 233 110 226 C98 238 75 236 65 225 C43 229 24 213 24 196 C11 183 15 165 26 153 C17 131 38 109 48 108 C47 92 70 76 82 76 C87 60 107 50 125 51 C131 36 149 30 166 34 C183 20 200 23 216 28 C232 14 246 23 259 29 C275 18 290 19 301 30 C328 24 339 38 347 51 C366 44 382 59 387 69 C405 68 421 82 425 98 C443 99 451 117 451 132 C467 134 473 155 472 166 C486 174 488 194 482 205 C494 223 483 238 475 243 C477 261 453 274 438 271 C430 286 400 275 394 278 C381 291 361 290 348 284 C331 299 305 288 295 294 C282 302 266 302 254 294 C236 303 215 298 205 291 C192 301 174 303 158 293 C138 292 125 268 134 240',
          1.65,
          2.8,
          1.7,
        ],
        // The lateral fissure and folds around the insula.
        [
          'M133 245 C136 216 149 211 167 205 C192 198 197 177 219 183 C241 188 244 169 262 171 C281 175 291 155 312 148 M163 206 C150 198 158 184 140 178 M193 192 C179 180 193 166 177 162',
          1.48,
          2.9,
          1.59,
          0.95,
          1,
          0.014,
        ],
        [
          'M144 251 C140 230 168 226 183 216 C200 201 204 196 226 199 C244 200 254 186 269 187 C289 190 296 169 315 169 C331 170 350 148 337 132 M246 189 C262 207 286 205 287 222',
          0.97,
          2.55,
          1.46,
        ],
        // Central sulcus and motor strip.
        [
          'M259 29 C268 49 239 51 241 68 C249 90 232 93 218 103 C201 118 221 132 202 147 C196 153 214 167 211 180 M216 28 C228 47 213 70 201 72 C189 75 198 98 183 113 C171 124 190 142 175 146',
          1.34,
          2.8,
          1.5,
          0.95,
          1,
          0.014,
        ],
        [
          'M272 41 C286 72 254 67 260 90 C266 111 232 110 238 132 C246 148 223 151 230 162 M272 94 C302 91 291 59 316 61 M264 156 C258 123 281 109 306 112 C316 114 317 99 333 101 M278 151 C276 122 305 139 321 123 M298 31 C290 43 292 55 299 61 M327 43 C344 61 313 72 324 90',
          1.0,
          2.8,
          1.37,
        ],
        // Forehead and orbital folds.
        [
          'M166 34 C159 59 189 47 192 70 M164 49 C133 44 155 80 125 77 C110 76 108 106 90 109 M125 51 C132 66 104 58 94 85 M82 76 C83 98 53 94 68 120 C72 127 61 147 46 141 C34 138 24 150 26 153 M48 108 C66 111 48 133 39 125 M25 169 C38 155 65 171 81 144 C93 123 110 128 111 111 C112 89 148 106 151 83 M148 72 C177 65 167 89 177 95 C183 99 181 107 175 112 M148 96 C137 116 153 116 151 132 C148 145 127 143 131 157 C135 173 111 177 107 162 C103 150 122 143 121 132 M131 112 C127 130 101 130 95 149 C83 178 64 171 66 193 M100 166 C109 182 84 189 96 200 C103 208 113 198 120 211 M47 176 C30 179 29 208 57 203 C78 199 68 216 86 217 M110 226 C132 220 118 193 135 194 M163 126 C173 137 143 151 158 165',
          1.01,
          2.75,
          1.37,
        ],
        // Temporal, parietal and occipital folds.
        [
          'M159 290 C148 276 153 259 171 254 C183 253 196 245 193 230 C192 218 226 215 236 213 M167 236 C172 251 150 241 144 262 M176 282 C170 268 196 268 208 253 C218 235 235 235 247 229 C262 217 263 237 281 236 C296 236 299 213 317 213 M206 292 C216 276 202 269 225 265 C246 263 236 246 269 249 M252 295 C235 291 237 279 254 275 C272 273 263 258 286 254 C313 248 312 231 325 231 C346 231 352 211 346 202 M281 290 C277 272 306 280 310 261 C322 245 344 246 351 232 M329 289 C313 279 340 257 364 259 C378 259 382 245 384 238',
          0.98,
          2.95,
          1.38,
        ],
        [
          'M347 51 C334 77 363 73 353 99 C344 114 368 123 353 141 M387 69 C365 73 383 97 366 104 M425 98 C416 114 388 97 388 119 C390 139 370 130 374 149 C379 165 355 158 350 181 C342 201 316 187 303 202 M451 132 C436 121 435 150 414 138 C398 121 403 159 386 173 C375 183 384 194 367 199 C344 207 388 226 359 242 M472 166 C456 171 444 145 431 163 C422 176 402 172 405 194 C407 206 383 203 384 224 M482 205 C462 207 470 182 450 182 C436 183 424 199 431 216 C435 229 404 218 409 241 C412 258 400 260 394 278 M475 243 C461 243 465 221 452 220 C431 213 456 202 443 197 M438 271 C446 251 422 263 428 245 C433 227 453 245 450 250',
          1,
          2.8,
          1.39,
        ],
        [
          'M203 41 L201 60 M87 114 C105 114 91 131 77 131 M55 183 C44 185 46 198 54 195 M135 86 L125 91 M200 93 C214 97 221 81 222 74 M275 103 L283 99 M310 77 L301 94 M299 142 L316 132 M400 85 L402 95 M329 182 L338 182 M366 267 C374 277 392 253 391 242 M225 288 L225 278 M187 287 L197 279 M81 193 L83 183 M115 186 L123 181 M251 204 L262 212 M281 268 L299 260 M418 183 L426 172 M368 179 L361 191',
          0.73,
          3.7,
          1.13,
          0.62,
        ],
      ],
      253,
      196,
      487,
      0.496,
      0.365,
    );
    return {
      draw(_, put) {
        for (let i = 0; i < count; i++) {
          const p = marks[i];
          put(i, p.x, p.y, p.z, p.r, p.ink, p.green);
        }
      },
    };
  }

  // Train on XOR. Store the forward passes before each full-batch update so
  // playback can slow down at the moments when the weights change fastest.
  function trainNetwork(widths) {
    const random = mulberry32(42);
    const layers = widths.slice(1).map((n, l) => {
      const m = widths[l];
      return Array.from({ length: n }, () => ({
        w: Array.from({ length: m }, () => (2 * random() - 1) * sqrt(6 / (m + n))),
        b: 0,
      }));
    });
    const sigmoid = x => 1 / (1 + exp(-x));
    const samples = [
      [-1, -1, 0],
      [-1, 1, 1],
      [1, 1, 0],
      [1, -1, 1],
    ];
    const history = [];
    for (let step = 0; step <= 160; step++) {
      const gradient = layers.map(layer => layer.map(({ w }) => ({ w: w.map(() => 0), b: 0 })));
      const values = [];
      let loss = 0;
      for (const [x, y, target] of samples) {
        const a = [[x, y]];
        for (const [l, layer] of layers.entries()) {
          const activate = l === layers.length - 1 ? sigmoid : Math.tanh;
          a.push(layer.map(({ w, b }) => activate(w.reduce((v, k, i) => v + k * a[l][i], b))));
        }
        const prediction = a[layers.length][0];
        loss -= Math.log(target ? prediction : 1 - prediction);
        values.push(a.flat());
        // Sigmoid with binary cross-entropy, then backpropagate through tanh.
        let error = [prediction - target];
        for (let l = layers.length - 1; l >= 0; l--) {
          const prev = a[l].map(() => 0);
          layers[l].forEach(({ w }, j) => {
            const g = gradient[l][j];
            g.b += error[j];
            for (let i = 0; i < w.length; i++) {
              g.w[i] += error[j] * a[l][i];
              prev[i] += error[j] * w[i];
            }
          });
          error = prev.map((v, i) => v * (1 - sq(a[l][i])));
        }
      }
      history.push({
        values,
        loss: loss / samples.length,
        weights: layers.flatMap(layer => layer.flatMap(unit => unit.w)),
      });
      const rate = 0.85 / samples.length;
      layers.forEach((layer, l) =>
        layer.forEach((unit, j) => {
          const g = gradient[l][j];
          unit.b -= rate * g.b;
          unit.w.forEach((w, i) => (unit.w[i] = w - rate * g.w[i]));
        }),
      );
    }
    return history;
  }

  function neuralNetwork() {
    const rand = mulberry32(3513261969);
    const widths = [2, 4, 5, 4, 1];
    const nodes = [],
      links = [];
    let history,
      previous = [];
    widths.forEach((width, l) => {
      const column = [];
      for (let j = 0; j < width; j++) {
        const node = {
          l,
          x: (l - 2) * 0.219,
          y: (j - (width - 1) * 0.5) * 0.176 - 0.071,
          radius: l === 4 ? 0.06 : l === 0 ? 0.049 : 0.044,
        };
        nodes.push(node);
        column.push(node);
        for (const source of previous) links.push({ source, target: node, phase: rand() * tau });
      }
      previous = column;
    });
    const grains = Array.from({ length: count }, () => ({
      phase: rand() * tau,
      u: rand(),
      v: rand() - 0.5,
      size: 0.95 + 0.65 * rand(),
    }));
    const perNode = 98,
      perLink = 38;
    const traceCount = count - perNode * nodes.length - perLink * links.length;
    const mix = (a, b, u) => a + (b - a) * u;
    return {
      duration: 20.25,
      draw(age, put) {
        history ??= trainNetwork(widths);
        // Fade the last training pass as the loss trace reaches its endpoint.
        const elapsed = Math.max(0, age - 3.25);
        const cycle = elapsed / 4.8;
        const pass = Math.floor(cycle),
          beat = cycle - pass;
        const sample = pass % 4;
        const progress = smooth(elapsed / (this.duration - 3.25));
        const signal = smooth(elapsed) * smooth(this.duration - age);
        const epoch = 160 * sq(progress);
        const lo = Math.floor(epoch),
          hi = Math.min(160, lo + 1);
        const a = history[lo],
          b = history[hi],
          first = history[0];
        const blend = (x, y) => mix(x, y, epoch - lo);
        const loss = blend(a.loss, b.loss);
        const uncertainty = Math.min(1, sqrt(loss / first.loss));
        const forward = beat * 10.5 - 0.68,
          backward = 4.64 - (beat - 0.5) * 10.8;
        const incoming = x => signal * bell((x - forward) / 0.41);
        const correction = x => signal * uncertainty * bell((x - backward) / 0.46);
        let i = 0;
        for (let j = 0; j < nodes.length; j++) {
          const n = nodes[j],
            l = n.l;
          const activity = blend(a.values[sample][j], b.values[sample][j]);
          const fire = incoming(l) * (0.52 + 0.48 * Math.abs(activity));
          const echo = correction(l);
          const pulse = fire + echo;
          for (let k = 0; k < perNode; k++) {
            const p = grains[i];
            const ring = k < 60;
            const angle = k * golden + j;
            const r = n.radius * (ring ? 1 + 0.115 * p.v : sqrt(p.u) * (0.42 + 0.07 * fire));
            const green = l === 4 || !ring ? 1 : fire;
            put(
              i++,
              n.x + r * cos(angle),
              n.y + r * sin(angle),
              0,
              p.size * (1 + 0.19 * fire + 0.075 * echo) * (l === 4 ? 1.3 : 1),
              (ring ? 0.8 : 0.55) + 0.25 * pulse + 0.19 * p.v,
              green,
            );
          }
        }
        for (let j = 0; j < links.length; j++) {
          const { source: s, target: d, phase } = links[j];
          const dx = d.x - s.x,
            dy = d.y - s.y,
            len = hypot(dx, dy);
          const weight = blend(a.weights[j], b.weights[j]);
          const strength = smooth(Math.abs(weight) / 1.3);
          const bend = 0.014 * uncertainty * sin(phase);
          for (let k = 0; k < perLink; k++) {
            const p = grains[i];
            const u = (k + p.u) / perLink;
            const fire = incoming(s.l + u),
              echo = correction(s.l + u);
            const packet = fire * (0.24 + 0.76 * strength);
            const v = mix(s.radius / len, 1 - d.radius / len, u);
            const deflect =
              sin(PI * u) * (bend + 0.005 * echo * cos(phase) + 0.004 * uncertainty * sin(p.phase)) +
              p.v * (0.003 + 0.005 * strength + 0.004 * packet + 0.003 * echo);
            put(
              i++,
              s.x + dx * v - (dy / len) * deflect,
              s.y + dy * v + (dx / len) * deflect,
              0,
              p.size * (0.8 + 0.32 * strength + 0.55 * packet + 0.24 * echo),
              0.14 + 0.58 * strength + 0.73 * packet + 0.38 * echo,
              mix(weight > 0 ? 0.48 : 0, 1, fire) * (1 - echo),
            );
          }
        }
        // A stippled loss trace. A square-root time axis opens up the
        // early iterations. The leading green dot follows the current loss.
        for (let k = 0; k < traceCount; k++) {
          const p = grains[i];
          const base = k < 130,
            tip = k >= traceCount - 32;
          const u = base ? Math.max(0, (k - 18) / 112) : tip ? progress : (k - 130 + p.u) / (traceCount - 162);
          const step = 160 * u * u,
            n = Math.floor(step);
          const value = mix(history[n].loss, history[Math.min(160, n + 1)].loss, step - n);
          const r = tip ? sqrt(p.u) * 0.013 : 0;
          const y = base ? Math.max(0, 18-k) * 0.0075 : (0.125 * value) / first.loss;
          const opacity = tip ? 0.96 : 0.84 * smooth(100 * (progress - u));
          put(
            i++,
            (u - 0.5) * 0.91 + r * cos(p.phase),
            0.45 - y + p.v * (base ? 0.003 : 0.008) + r * sin(p.phase),
            0,
            p.size * (base ? 0.74 : tip ? 1.35 : 1),
            base ? 0.32 : opacity,
            base ? 0 : 1,
          );
        }
      },
    };
  }

  // Each drawing has its own seed so reordering or removing one preserves the others.
  return {
    bell: classic('bell'),
    sheet: classic('sheet'),
    km: classic('km'),
    helix: helix(),
    pedigree: classic('pedigree'),
    brain: brain(),
    density: density(),
    capsule: capsule(),
    ai: neuralNetwork(),
  };
}
