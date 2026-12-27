// Runs inside the game (see run.mjs). Returns the measurements; run.mjs compares them with limits.json.
export async function measure({ seconds }) {
  const g = window.__game,
    R = g.renderer,
    wait = (ms) => new Promise((r) => setTimeout(r, ms)),
    spots = {
      'Porta Nigra': g.SPAWN,
      Hauptmarkt: g.SPOTS.MARKET_SPAWN,
      Cathedral: g.SPOTS.DOM_SPAWN,
      Hauptbahnhof: g.SPOTS.STATION_SPAWN,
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
      const top = P.m.geometry.attributes.iTop.array;
      for (let n = 0; n < P.m.count; n++) {
        P.m.getMatrixAt(n, M);
        const e = M.elements,
          i = P.list.findIndex((p) => p.on && Math.abs(p.x - e[12]) < 1e-3 && Math.abs(p.z - e[14]) < 1e-3);
        if (i < 0) continue;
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

  // ---- real driving, in real time, by day and on a rainy night
  {
    g.resume();
    Object.assign(g.touch, { on: true, easy: true }); // the car drives itself
    for (const [name, at, weather, time] of [
      ['Day, Hauptmarkt', spots.Hauptmarkt, 'clear', 0],
      ['Day, Porta Nigra', spots['Porta Nigra'], 'clear', 0],
      ['Rainy night', spots['Porta Nigra'], 'rain', 2],
    ]) {
      console.info('perf: driving, ' + name);
      g.go(at);
      g.setWeather(weather, true);
      g.setTime(time);
      g.assist.parked = false;
      await wait(300);
      const t = [];
      let frame = R.info.render.frame,
        last = performance.now(),
        far = 0,
        run = true;
      const tick = () => {
        if (R.info.render.frame !== frame) {
          const now = performance.now();
          t.push(now - last);
          last = now;
          frame = R.info.render.frame;
          far = Math.max(far, Math.hypot(g.car.x - at[0], g.car.z - at[1]));
        }
        if (run) requestAnimationFrame(tick);
      };
      tick();
      await wait(seconds * 1000);
      run = false;
      t.push(performance.now() - last);
      const s = t.slice(1).sort((a, b) => a - b);
      out.drives[name] = {
        fps: (1000 * s.length) / s.reduce((a, b) => a + b, 0),
        slowFrameMs: s[Math.floor(s.length * 0.99)],
        freezeMs: s.at(-1),
        metres: far,
      };
    }
  }
  out.lateShaders = R.info.programs.length - shaders;
  out.size = [R.domElement.width, R.domElement.height];
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  out.gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  return out;
}
