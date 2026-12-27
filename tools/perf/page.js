// Runs inside the game (see run.mjs). Returns the measurements; run.mjs compares them with limits.json.
export async function measure({ seconds, route, only }) {
  const g = window.__game,
    R = g.renderer,
    wait = (ms) => new Promise((r) => setTimeout(r, ms)),
    spots = {
      'Porta Nigra': g.SPAWN,
      Hauptmarkt: g.SPOTS.MARKET_SPAWN,
      Cathedral: g.SPOTS.DOM_SPAWN,
      Hauptbahnhof: g.SPOTS.STATION_SPAWN,
      Kornmarkt: g.SPOTS.KORN_SPAWN,
      Römerbrücke: g.SPOTS.BRIDGE_SPAWN,
      Westbahnhof: g.SPOTS.WEST_SPAWN,
    },
    out = { places: {}, drives: {} };
  document.querySelector('#start').click();
  g.setWeather('clear', true);
  g.setTime(0);
  const shaders = R.info.programs.length;

  // ---- the scene must stay light, whatever the computer
  const gl = R.getContext(),
    px = new Uint8Array(4),
    draw = () => {
      const t = performance.now();
      g.composer.render();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // waits for the graphics chip
      return performance.now() - t;
    };
  R.setAnimationLoop(null);
  for (const [name, at] of Object.entries(spots)) {
    console.info('perf: looking around, ' + name);
    const p = (out.places[name] = { triangles: 0, calls: 0, gpuMs: 0 });
    for (let turn = 0; turn < 4; turn++) {
      g.go([at[0], at[1], at[2] + (turn * Math.PI) / 2]);
      for (let i = 0; i < 20; i++) g.frame(performance.now());
      R.info.autoReset = false;
      R.info.reset();
      draw();
      p.triangles = Math.max(p.triangles, R.info.render.triangles);
      p.calls = Math.max(p.calls, R.info.render.calls);
      R.info.autoReset = true;
      {
        const t = Array.from({ length: 9 }, draw).sort((a, b) => a - b);
        p.gpuMs = Math.max(p.gpuMs, t[4]);
      }
    }
  }

  // ---- everybody keeps their clothes while the car moves through the crowd
  console.info('perf: watching clothes');
  {
    const P = g.people,
      M = new g.THREE.Matrix4(),
      worn = new Map(),
      [x, z] = spots.Hauptmarkt;
    out.shirtChanges = out.shirtChecks = out.inCar = out.behind = 0;
    g.go(spots.Hauptmarkt);
    for (let i = 0; i < 20; i++) g.frame(performance.now()); // the camera has to arrive too
    for (let f = 0; f < 1500; f++) {
      const a = f * 0.004;
      Object.assign(g.car, { x: x + Math.sin(a) * 25, z: z + Math.sin(a * 1.3) * 30, vx: 10 });
      g.advance(1 / 60, { throttle: 0, brake: 0, steer: 0, handbrake: 0 });
      if (f % 5) continue;
      for (const { m } of P.draw.list)
        for (let n = 0; n < m.count; n++) {
          const top = m.geometry.attributes.iTop.array;
          m.getMatrixAt(n, M);
          const e = M.elements,
            here = (p) => p.on && Math.abs(p.x - e[12]) < 1e-3 && Math.abs(p.z - e[14]) < 1e-3,
            i = P.list.findIndex(here);
          if (i < 0 || i !== P.list.findLastIndex(here)) continue; // two on one spot cannot be told apart
          const c = top.slice(n * 3, n * 3 + 3).join();
          out.shirtChecks++;
          if (worn.has(i) && worn.get(i) !== c) out.shirtChanges++;
          worn.set(i, c);
        }
    }
  }

  // ---- parked in the crowd for a minute: people walk round the car and stay out of the closed streets
  g.go(spots.Hauptmarkt);
  for (let f = 0; f < 3600; f++) {
    g.advance(1 / 60, { throttle: 0, brake: 1, steer: 0, handbrake: 1 });
    const [c, s] = g.car.fwd;
    for (const p of g.people.list) {
      if (!p.on) continue;
      const dx = p.x - g.car.x,
        dz = p.z - g.car.z;
      if (Math.abs(dx * c + dz * s) < 2.4 && Math.abs(-dx * s + dz * c) < 1.15) out.inCar++;
      if (g.border.closed(p.x, p.z)) out.behind++;
    }
  }

  // everybody in town stands around the car
  const gather = () => {
    const P = g.people,
      { x, z } = g.car;
    for (const p of P.list)
      if (!p.on || Math.hypot(p.x - x, p.z - z) > 24)
        for (let k = 0; k < 12; k++) {
          const a = Math.random() * 6.283,
            d = 5 + Math.random() * 17,
            px = x + Math.cos(a) * d,
            pz = z + Math.sin(a) * d;
          if (!P.free(px, pz)) continue;
          Object.assign(p, { on: true, x: px, z: pz, wait: 0, dodge: 0 });
          P.goal(p, 3);
          break;
        }
  };
  const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));

  // ---- real driving, in real time, by day and on a rainy night
  {
    g.resume();
    Object.assign(g.touch, { on: true, easy: true }); // the car drives itself
    for (const [name, at, weather, time, crowd, wild, trip, speed] of [
      ['Hauptmarkt to Hauptbahnhof', spots.Hauptmarkt, 'clear', 0, false, false, spots.Hauptbahnhof],
      ['Hauptmarkt to Westbahnhof', spots.Hauptmarkt, 'clear', 0, false, false, spots.Westbahnhof, 21],
      ['Drifts and crashes, day', spots.Hauptbahnhof, 'clear', 0, false, true],
      ['Drifts and crashes, night', spots['Porta Nigra'], 'rain', 2, false, true],
      ['Crowd, day', spots.Hauptmarkt, 'clear', 0, true],
      ['Crowd, rainy night', spots.Hauptmarkt, 'rain', 2, true],
      ['Day, Hauptmarkt', spots.Hauptmarkt, 'clear', 0],
      ['Day, Porta Nigra', spots['Porta Nigra'], 'clear', 0],
      ['Rainy night', spots['Porta Nigra'], 'rain', 2],
      ['Rainy night, Römerbrücke', spots.Römerbrücke, 'rain', 2],
    ]) {
      if (only && !name.toLowerCase().includes(only)) continue;
      console.info('perf: driving, ' + name);
      if (crowd || wild) g.go(at);
      else g.goTo(at); // as the start buttons do
      g.setWeather(weather, true);
      g.setTime(time);
      g.touch.on = !crowd && !wild;
      g.assist.parked = !!(crowd || wild);
      if (crowd) gather();
      const way = trip ? await route(at, trip, speed) : null;
      await wait(300);
      const t = [];
      let frame = R.info.render.frame,
        last = performance.now(),
        far = 0,
        gathered = 0,
        hits = 0,
        slides = 0,
        near = 0,
        gpu = 0,
        run = true;
      const tick = () => {
        if (!run) return; // or the last picture would press the keys again for the drives after this one
        if (wild) {
          // thrown sideways at full speed into whatever is there, again and again
          const now = performance.now(),
            c = g.car;
          if (now - gathered > 1500) {
            gathered = now;
            g.go(at);
            const a = c.psi + hits * 0.9;
            Object.assign(c, { vx: Math.cos(a) * 22, vz: Math.sin(a) * 22 });
            hits++;
            key('KeyW', true);
            key('KeyA', true);
            key('Space', true);
          }
          if (c.slip > 0.35) slides++;
        }
        if (crowd) {
          const now = performance.now();
          if (now - gathered > 500) {
            gathered = now;
            gather();
            near = Math.max(
              near,
              g.people.list.filter((p) => p.on && Math.hypot(p.x - g.car.x, p.z - g.car.z) < 25).length,
            );
            key('KeyW', Math.hypot(g.car.vx, g.car.vz) < 9);
            key('KeyA', true);
          }
        }
        if (R.info.render.frame !== frame) {
          const now = performance.now();
          // the long drives run at double speed: every street is still drawn, in half the time, and each picture has
          // more to work out than in the real game
          if (way) {
            const dt = Math.min(0.05, (now - last) / 1000);
            g.advance(dt, g.assist.update(dt));
          }
          t.push(now - last);
          last = now;
          frame = R.info.render.frame;
          far = Math.max(far, Math.hypot(g.car.x - at[0], g.car.z - at[1]));
        }
        requestAnimationFrame(tick);
      };
      tick();
      if (way) {
        const late = performance.now() + 100e3;
        while (way.left() > 12 && performance.now() < late) await wait(250);
        way.done();
      } else await wait(seconds * 1000);
      run = false;
      t.push(performance.now() - last); // before anything else is measured
      if (crowd || wild) {
        key('Space', false);
        key('KeyW', false);
        key('KeyA', false);
        gpu = Array.from({ length: 9 }, draw).sort((a, b) => a - b)[4];
      }
      const s = t.slice(1).sort((a, b) => a - b);
      out.drives[name] = {
        fps: (1000 * s.length) / s.reduce((a, b) => a + b, 0),
        slowFrameMs: s[Math.floor(s.length * 0.99)],
        freezeMs: s.at(-1),
        metres: far,
        left: way?.left(),
        lifted: way?.lifted(),
        length: way?.length,
        near,
        gpu,
        slides: wild ? slides : null,
      };
    }
  }
  out.lateShaders = R.info.programs.length - shaders;
  out.size = [R.domElement.width, R.domElement.height];
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  out.gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  return out;
}
