/* ==========================================================================
 *  app.js  -  user interface of the Floating Wind Hydrodynamics Lab
 * ==========================================================================
 *  Platform switch, wave controls, tabs, figures, animations and the four guided
 *  exercises. All the numbers come from js/hydro.js (no physics in this file),
 *  and all the exercise answers are computed at runtime with the same solver as
 *  the plots: nothing is hard-coded.
 *
 *  Conventions: see js/hydro.js and the Conventions tab. e^{+iwt}, RAO = Xi / zeta_a,
 *  head waves (beta = 0), damping = radiation B(w) + linear B_lin (lindrag).
 * ========================================================================== */
(function () {
  "use strict";
  const HY = window.WOEP_HYDRO, PL = window.WOEP_PLOTS, fmt = PL.fmt;
  const $ = (id) => document.getElementById(id);
  const DEG = 180 / Math.PI, TWO_PI = 2 * Math.PI;
  const KEYS = ["semisub", "spar", "barge"];
  const NAMES = { semisub: "Semisub", spar: "Spar", barge: "Barge" };
  const DOFN = ["surge", "sway", "heave", "roll", "pitch", "yaw"];
  const SUBS = ["₁", "₂", "₃", "₄", "₅", "₆"];
  const VERSION = "1.0.0";
  // instructor mode: index.html?instructor or index.html#instructor (a Show solution button in every exercise)
  const INSTRUCTOR = /(^|[?&#])instructor\b/.test(location.search + location.hash);

  // ------------------------------------------------------------ data, models
  const models = {}, cache = {};
  for (const k of KEYS) models[k] = HY.createModel(window.WOEP_DATA[k]);
  const TG = []; for (let T = 3; T <= 30.0001; T += 0.05) TG.push(+T.toFixed(2));   // display grid

  /** Curves and natural periods of one platform, computed once. */
  function curves(k) {
    if (cache[k]) return cache[k];
    const m = models[k];
    const R = TG.map((T) => m.rao(TWO_PI / T));
    const Rn = m.w.map((w) => m.rao(w));                 // at the 50 Nemoh periods
    const np = m.naturalPeriods();
    const peaks = {};
    for (const j of [0, 2, 4]) {
      const a = R.map((r) => Math.hypot(r.coupled.re[j], r.coupled.im[j]));
      let best = null;
      for (let i = 1; i < a.length - 1; i++) if (a[i] > a[i - 1] && a[i] >= a[i + 1] && (!best || a[i] > best.v)) best = { T: TG[i], v: a[i] };
      peaks[j] = best;
    }
    return (cache[k] = { R, Rn, np, peaks });
  }

  // ------------------------------------------------------------------ state
  const DEFAULTS = { p: "semisub", T: 10, H: 2, xAxis: "T", band: [5, 20],
    tab: "coef", raoDof: 4, coefDof: 4, coefCoupling: false, coefOverlay: false, raoOverlay: false,
    raoCoupled: true, raoSingle: true, timeDof: 4 };
  const state = JSON.parse(JSON.stringify(DEFAULTS));
  const anim = { playing: false, tt: 0, speed: 2, last: 0 };
  let tnOpen = false;     // natural periods hidden (tables, RAO markers, Compare rows) until Exercise 2 is answered
  let ex0Open = false;    // period of the semisub heave-excitation minimum hidden in the notes until Exercise 0 is answered
  const pres = { data: {}, loading: {}, comps: { inc: true, dif: true, rad: true, hs: false } };

  // ------------------------------------------------------------------ helpers
  const cabs = (c, j) => Math.hypot(c.re[j], c.im[j]);
  const carg = (c, j) => Math.atan2(c.im[j], c.re[j]);
  const raoScale = (j) => (j >= 3 ? DEG : 1);
  const raoUnit = (j) => (j >= 3 ? "deg/m" : "m/m");
  const ampUnit = (j) => (j >= 3 ? "deg" : "m");
  const unitA = (j) => (j >= 3 ? "kg·m²" : "kg"), unitB = (j) => (j >= 3 ? "N·m·s/rad" : "N·s/m");
  const unitF = (j) => (j >= 3 ? "N·m/m" : "N/m"), unitK = (j) => (j >= 3 ? "N·m/rad" : "N/m");
  const sym = (s, j) => `${s}<sub>${j}</sub>`;
  /** number for data tables: 5 significant digits, MATLAB-like exponent (4.2784e10) */
  function fe(v, n = 5) {
    if (!isFinite(v)) return "–";
    const a = Math.abs(v);
    if (a !== 0 && (a >= 1e4 || a < 1e-3)) return v.toExponential(n - 1).replace("e+", "e").replace("-", "−");
    return (+v.toPrecision(n)).toString().replace("-", "−");
  }
  const cplx = (re, im, n = 5) => `${fe(re, n)} ${im < 0 ? "−" : "+"} ${fe(Math.abs(im), n)} i`;
  const wrap180 = (d) => { let x = ((d + 180) % 360 + 360) % 360 - 180; return x === -180 ? 180 : x; };
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const xv = (T) => (state.xAxis === "T" ? T : TWO_PI / T);
  const xAxisOpts = () => state.xAxis === "T"
    ? { xRange: [3, 30], xLabel: "Period T (s)", xName: "T (s)" }
    : { xRange: [TWO_PI / 30, TWO_PI / 3], xLabel: "Frequency ω (rad/s)", xName: "ω (rad/s)" };
  function bandOpts() {
    const [a, b] = state.band;
    return [{ x0: xv(a), x1: xv(b), fill: "var(--band)", label: "wave band (indicative)" }];
  }
  function irrBand(k) { return k === "barge" ? [{ x0: xv(3), x1: xv(5), fill: "var(--irr)", label: "less reliable" }] : []; }
  const wave = () => HY.waveInfo(state.T, state.H, models[state.p].h, models[state.p].g);

  // ======================================================================
  //  CONTROLS
  // ======================================================================
  function buildControls() {
    const T = $("Trange"), Tn = $("Tnum"), H = $("Hrange"), Hn = $("Hnum");
    const setT = (v) => { v = Math.min(30, Math.max(3, +v)); if (isFinite(v)) { state.T = v; update(); } };
    const setH = (v) => { v = +v; if (isFinite(v) && v > 0) { state.H = Math.min(v, 30); update(); } };
    T.addEventListener("input", () => setT(T.value));
    Tn.addEventListener("change", () => setT(Tn.value));
    H.addEventListener("input", () => setH(H.value));
    Hn.addEventListener("change", () => setH(Hn.value));
    document.querySelectorAll("#platformSwitch button").forEach((b) => b.addEventListener("click", () => { state.p = b.dataset.p; update(); }));
    document.querySelectorAll("#xAxisSwitch button").forEach((b) => b.addEventListener("click", () => { state.xAxis = b.dataset.x; update(); }));
    $("band0").addEventListener("change", (e) => { state.band[0] = Math.max(1, +e.target.value || 5); update(); });
    $("band1").addEventListener("change", (e) => { state.band[1] = Math.max(state.band[0] + 0.5, +e.target.value || 20); update(); });
    $("resetBtn").addEventListener("click", () => {
      const tab = state.tab; Object.assign(state, JSON.parse(JSON.stringify(DEFAULTS))); state.tab = tab;
      anim.tt = 0; update();
    });
    document.querySelectorAll("#tabs button").forEach((b) => b.addEventListener("click", () => {
      state.tab = b.dataset.tab;
      try { history.replaceState(null, "", "#" + state.tab); } catch (e) { /* file:// in some browsers */ }
      update(); window.scrollTo(0, 0);
    }));
    // deep link: index.html#time opens the Time domain tab (handy for slides); #pres, the old pressure tab, maps to it
    const h = ((location.hash || "").slice(1) === "pres") ? "time" : (location.hash || "").slice(1);
    if (document.querySelector(`#tabs [data-tab="${h}"]`)) state.tab = h;
    window.addEventListener("hashchange", () => { const t = location.hash.slice(1); if (t !== state.tab && document.querySelector(`#tabs [data-tab="${t}"]`)) { state.tab = t; update(); } });
    const dofSeg = (id, key, list, labels) => {
      $(id).innerHTML = list.map((j, i) => `<button type="button" data-j="${j}">${labels ? labels[i] : DOFN[j]}</button>`).join("");
      $(id).querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { state[key] = +b.dataset.j; update(); }));
    };
    dofSeg("coefDof", "coefDof", [0, 1, 2, 3, 4, 5]);
    dofSeg("raoDof", "raoDof", [0, 2, 4]);
    dofSeg("timeDof", "timeDof", [0, 2, 4]);
    const chk = (id, key) => $(id).addEventListener("change", (e) => { state[key] = e.target.checked; update(); });
    chk("coefCoupling", "coefCoupling"); chk("coefOverlay", "coefOverlay"); chk("raoOverlay", "raoOverlay");
    chk("raoCoupled", "raoCoupled"); chk("raoSingle", "raoSingle");
    for (const [id, c] of [["pInc", "inc"], ["pDif", "dif"], ["pRad", "rad"], ["pHs", "hs"]]) $(id).addEventListener("change", (e) => { pres.comps[c] = e.target.checked; update(); });
    $("tnShow").addEventListener("click", () => openNatural());
    $("cmpSet").addEventListener("click", () => { state.T = 10; state.H = 5; update(); });
    // full screen buttons
    document.querySelectorAll(".fs-btn").forEach((btn) => btn.addEventListener("click", () => {
      const fig = btn.closest(".fig"), on = !fig.classList.contains("full");
      document.querySelectorAll(".fig.full").forEach((f) => f.classList.remove("full"));
      document.body.classList.toggle("has-full", on);
      if (on) fig.classList.add("full");
      btn.textContent = on ? "✕" : "⛶";
      update();
    }));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") { const f = document.querySelector(".fig.full"); if (f) f.querySelector(".fs-btn").click(); } });
    buildPlayers();
    let rt = 0;
    window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(update, 120); });
  }

  function syncControls() {
    $("Trange").value = state.T; $("Tnum").value = +state.T.toFixed(2);
    $("Hrange").value = Math.min(15, state.H); $("Hnum").value = state.H;
    $("band0").value = state.band[0]; $("band1").value = state.band[1];
    const act = (sel, f) => document.querySelectorAll(sel).forEach((b) => b.classList.toggle("active", f(b)));
    act("#platformSwitch button", (b) => b.dataset.p === state.p);
    act("#xAxisSwitch button", (b) => b.dataset.x === state.xAxis);
    act("#tabs button", (b) => b.dataset.tab === state.tab);
    act("#coefDof button", (b) => +b.dataset.j === state.coefDof);
    act("#raoDof button", (b) => +b.dataset.j === state.raoDof);
    act("#timeDof button", (b) => +b.dataset.j === state.timeDof);
    for (const id of ["coefCoupling", "coefOverlay", "raoOverlay", "raoCoupled", "raoSingle"]) $(id).checked = state[id];
    document.querySelectorAll(".tabpane").forEach((p) => p.classList.toggle("active", p.id === "pane-" + state.tab));
    const wv = wave(), m = models[state.p];
    $("waveTable").innerHTML =
      `<tr><td>ζ<sub>a</sub> = H/2</td><td>${fmt(wv.zetaA)} m</td><td>f</td><td>${wv.f.toFixed(4)} Hz</td></tr>` +
      `<tr><td>ω</td><td>${wv.w.toFixed(4)} rad/s</td><td>k</td><td>${wv.k.toFixed(5)} rad/m</td></tr>` +
      `<tr><td>λ</td><td>${wv.lambda.toFixed(1)} m</td><td>kh</td><td>${wv.kh.toFixed(2)}</td></tr>`;
    $("waveNote").innerHTML = `k from ω² = g k tanh(kh), water depth h = ${m.h} m (${NAMES[state.p]}). ` +
      (wv.kh > Math.PI ? "kh &gt; π: deep water, λ ≈ gT²/2π = " + wv.lambdaDeep.toFixed(1) + " m." : `kh &lt; π: finite depth (the deep-water λ = gT²/2π would be ${wv.lambdaDeep.toFixed(0)} m).`) +
      " Head waves: the wave travels along +x and meets the rotor side first.";
  }

  function renderMessages() {
    const msgs = [];
    if (state.p === "barge" && state.T < 5) msgs.push(["warn", "Caution", "Below about 5 s the barge coefficients are affected by the irregular frequencies of the panel method (the radiation damping becomes negative at T ≤ 4.65 s). The range is shaded grey in the plots."]);
    if ((state.tab === "time" && presOn()) || state.tab === "cmp") {
      const m = models[state.tab === "time" ? state.p : "semisub"], iw = nearestIndex(m.w, TWO_PI / state.T);
      if (Math.abs(m.T[iw] - state.T) > 0.01) msgs.push(["info", "Note", `Pressure data exist only at the 50 computed periods: the pressure is shown at T = ${m.T[iw].toFixed(2)} s, the closest to the selected ${state.T.toFixed(2)} s.${state.tab === "time" ? " The hull motion and the wave use the selected period." : ""}`]);
    }
    $("messages").innerHTML = msgs.map(([c, t, s]) => `<div class="msg ${c}"><b>${t}</b>${s}</div>`).join("");
  }
  const nearestIndex = (arr, v) => { let b = 0; for (let i = 1; i < arr.length; i++) if (Math.abs(arr[i] - v) < Math.abs(arr[b] - v)) b = i; return b; };

  // ======================================================================
  //  MAIN UPDATE
  // ======================================================================
  function update() {
    syncControls();
    renderMessages();
    const t = state.tab;
    if (t === "conv") renderConventions();
    if (t === "coef") renderCoefficients();
    if (t === "rao") renderRAO();
    if (t === "tn") renderNatural();
    if (t === "time") { renderTime(); timeNotes(); }
    if (t === "cmp") renderCompare();
    exercises.forEach((e) => e.refreshIfStale && e.refreshIfStale());
  }

  // ======================================================================
  //  CONVENTIONS
  // ======================================================================
  /** pad = {t, r, b}: pixels kept free at the top, on the right and at the bottom (labels, colour bar). */
  function viewMap(svg, xmin, xmax, zmin, zmax, pad = {}) {
    const W = Math.max(svg.clientWidth || 600, 200), H = Math.max(svg.clientHeight || 400, 150);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const pt = pad.t || 0, pr = pad.r || 0, pb = pad.b || 0;
    const sc = Math.min((W - pr) / (xmax - xmin), (H - pt - pb) / (zmax - zmin));
    const ox = (W - pr - sc * (xmax - xmin)) / 2, oz = (H - pt - pb - sc * (zmax - zmin)) / 2;
    return { W, H, sc, X: (x) => ox + (x - xmin) * sc, Y: (z) => H - pb - oz - (z - zmin) * sc };
  }
  /** Floater + turbine drawn in body coordinates; tf maps body (x, z) to the global (x, z). */
  function drawDevice(v, d, tf, opts = {}) {
    const P = (pts) => pts.map(([x, z]) => { const [a, b] = tf(x, z); return `${v.X(a).toFixed(1)},${v.Y(b).toFixed(1)}`; }).join(" ");
    let s = "";
    // opts.outline: hull edge only (the fill, or the pressure, is painted underneath on a canvas)
    for (const poly of d.drawing.silhouette) s += `<polygon points="${P(poly)}" fill="${opts.outline ? "none" : "var(--steel)"}" stroke="var(--steel-edge)" stroke-width="1"/>`;
    const tb = d.drawing.towerBase, tu = d.drawing.turbine, hub = tu.hubHeight, R = tu.rotorRadius;
    if (d.drawing.freeboard < tb) s += `<polygon points="${P([[-5, d.drawing.freeboard], [5, d.drawing.freeboard], [5, tb], [-5, tb]])}" fill="var(--steel)" stroke="var(--steel-edge)"/>`;
    const r0 = tu.towerBaseDiameter / 2, r1 = tu.towerTopDiameter / 2, top = hub - 3;
    s += `<polygon points="${P([[-r0, tb], [r0, tb], [r1, top], [-r1, top]])}" fill="var(--turbine)" stroke="var(--steel-edge)" stroke-width="0.8"/>`;
    s += `<polygon points="${P([[-tu.overhang + 2, top], [8, top], [8, hub + 4], [-tu.overhang + 2, hub + 4]])}" fill="var(--turbine)" stroke="var(--steel-edge)" stroke-width="0.8"/>`;
    if (opts.noRotor) return s;
    const [hx, hz] = tf(-tu.overhang, hub), [ax, az] = tf(-tu.overhang, hub + R), [bx, bz] = tf(-tu.overhang, hub - R);
    s += `<line x1="${v.X(ax)}" y1="${v.Y(az)}" x2="${v.X(bx)}" y2="${v.Y(bz)}" stroke="var(--steel-edge)" stroke-width="${opts.thin ? 2 : 3}" stroke-linecap="round"/>`;
    s += `<circle cx="${v.X(hx)}" cy="${v.Y(hz)}" r="${opts.thin ? 3 : 4}" fill="var(--steel-edge)"/>`;
    return s;
  }
  const zMinOf = (d) => Math.min(...d.drawing.silhouette.flat().map((p) => p[1]));
  const arrowDefs = (id, col) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${col}"/></marker>`;

  function renderConventions() {
    const d = window.WOEP_DATA[state.p], svg = $("convSketch");
    const zmin = Math.min(zMinOf(d) - 12, -45), v = viewMap(svg, -175, 175, zmin, 285);   // at least 45 m below the SWL: room for the wave and y labels
    const c1 = cssVar("--dof1"), c3 = cssVar("--dof3"), c5 = cssVar("--dof5"), ink = cssVar("--ink"), sea = cssVar("--sea-line");
    let s = `<defs>${arrowDefs("a1", c1)}${arrowDefs("a3", c3)}${arrowDefs("a5", c5)}${arrowDefs("ak", ink)}${arrowDefs("as", sea)}</defs>`;
    s += `<rect x="0" y="${v.Y(0)}" width="${v.W}" height="${v.H - v.Y(0)}" fill="var(--sea)"/>`;
    s += `<line x1="0" x2="${v.W}" y1="${v.Y(0)}" y2="${v.Y(0)}" stroke="var(--sea-line)" stroke-width="1.5"/>`;
    s += `<text x="${v.W - 6}" y="${v.Y(0) - 5}" text-anchor="end" font-size="11.5" fill="var(--muted)">SWL</text>`;
    s += drawDevice(v, d, (x, z) => [x, z]);
    // axes at O
    const O = [v.X(0), v.Y(0)], L = 70 * v.sc;
    s += `<line x1="${O[0]}" y1="${O[1]}" x2="${O[0] + L}" y2="${O[1]}" stroke="${ink}" stroke-width="2" marker-end="url(#ak)"/>`;
    s += `<line x1="${O[0]}" y1="${O[1]}" x2="${O[0]}" y2="${O[1] - L}" stroke="${ink}" stroke-width="2" marker-end="url(#ak)"/>`;
    s += `<text x="${O[0] + L + 4}" y="${O[1] + 14}" font-size="13" font-weight="700">x</text><text x="${O[0] + 6}" y="${O[1] - L}" font-size="13" font-weight="700">z</text>`;
    // y axis into the page: ⊗ centred on O (right-handed with x right and z up)
    const cr = 7, cx4 = cr * 0.62;
    s += `<circle cx="${O[0]}" cy="${O[1]}" r="${cr}" fill="var(--panel)" stroke="${ink}" stroke-width="1.6"/>`;
    s += `<path d="M${O[0] - cx4},${O[1] - cx4} L${O[0] + cx4},${O[1] + cx4} M${O[0] - cx4},${O[1] + cx4} L${O[0] + cx4},${O[1] - cx4}" stroke="${ink}" stroke-width="1.6"/>`;
    s += `<text x="${O[0] - 9}" y="${O[1] + 19}" text-anchor="end" font-size="13" font-weight="700">O</text><text x="${O[0] + 9}" y="${O[1] + 21}" font-size="13" font-weight="700">y</text>`;
    // DOF arrows
    const yS = v.Y(25), xS = v.X(60);
    s += `<line x1="${xS}" y1="${yS}" x2="${xS + 50}" y2="${yS}" stroke="${c1}" stroke-width="3" marker-end="url(#a1)"/><text x="${xS + 54}" y="${yS + 4}" font-size="12.5" fill="${c1}" font-weight="600">ξ₁ surge</text>`;
    const xH = v.X(-75);
    s += `<line x1="${xH}" y1="${v.Y(5)}" x2="${xH}" y2="${v.Y(5) - 50}" stroke="${c3}" stroke-width="3" marker-end="url(#a3)"/><text x="${xH - 6}" y="${v.Y(5) - 54}" font-size="12.5" fill="${c3}" font-weight="600" text-anchor="middle">ξ₃ heave</text>`;
    const rr = 95 * v.sc, a0 = -100 * Math.PI / 180, a1 = -55 * Math.PI / 180;     // arc above O, clockwise = positive pitch
    const p0 = [O[0] + rr * Math.cos(a0), O[1] + rr * Math.sin(a0)], p1 = [O[0] + rr * Math.cos(a1), O[1] + rr * Math.sin(a1)];
    s += `<path d="M${p0[0]},${p0[1]} A${rr},${rr} 0 0 1 ${p1[0]},${p1[1]}" fill="none" stroke="${c5}" stroke-width="3" marker-end="url(#a5)"/>`;
    { const tx = Math.min(p1[0] + 8, v.W - 128); s += `<text x="${tx}" y="${p1[1] - 18}" font-size="12.5" fill="${c5}" font-weight="600">ξ₅ pitch &gt; 0:<tspan x="${tx}" dy="15">tower top downwind</tspan></text>`; }
    // wind and wave
    const yw = v.Y(200);
    s += `<line x1="${v.X(-170)}" y1="${yw}" x2="${v.X(-125)}" y2="${yw}" stroke="${ink}" stroke-width="2" marker-end="url(#ak)"/><text x="${v.X(-170)}" y="${yw - 7}" font-size="12">wind</text>`;
    let wp = ""; for (let x = -170; x <= -120; x += 2) wp += `${x === -170 ? "M" : "L"}${v.X(x)},${v.Y(0) - 6 * Math.sin((x + 170) / 50 * 2 * Math.PI)}`;
    s += `<path d="${wp}" fill="none" stroke="${sea}" stroke-width="2"/><line x1="${v.X(-170)}" y1="${v.Y(0) + 20}" x2="${v.X(-125)}" y2="${v.Y(0) + 20}" stroke="${sea}" stroke-width="2" marker-end="url(#as)"/>`;
    s += `<text x="${v.X(-170)}" y="${v.Y(0) + 36}" font-size="12" fill="${sea}">waves, β = 0</text>`;
    s += `<text x="${v.X(-tu(d)) - 6}" y="${v.Y(d.drawing.turbine.hubHeight + d.drawing.turbine.rotorRadius) + 4}" font-size="11.5" text-anchor="end" fill="var(--muted)">rotor plane (y–z)</text>`;
    svg.innerHTML = s;
    if (!$("symTable").innerHTML) {
      const rows = [
        ["ζ(t), ζ<sub>a</sub>, H", "wave elevation at O, amplitude, height H = 2ζ<sub>a</sub>", "m"],
        ["ω, f, T", "frequency, ω = 2πf = 2π/T", "rad/s, Hz, s"],
        ["k, λ, h", "wavenumber (ω² = g k tanh kh), wavelength, water depth", "rad/m, m, m"],
        ["ξ<sub>j</sub>(t), Ξ̂", "body motions j = 1…6 and their complex amplitudes", "m, rad"],
        ["M", "mass matrix about O", "kg, kg·m, kg·m²"],
        ["A(ω), A(0)", "added mass; A(0): long-period limit (≈ value at T = 30 s here)", "kg, kg·m²"],
        ["B(ω)", "radiation damping (panel method)", "N·s/m, N·m·s/rad"],
        ["B<sub>lin</sub>", "linear damping, constant (lindrag of the data files)", "N·s/m, N·m·s/rad"],
        ["K = K<sub>hs</sub> + K<sub>g</sub> + K<sub>m</sub>", "restoring: hydrostatic + gravity + mooring", "N/m, N·m/rad"],
        ["F̂<sub>exc</sub> = F̂<sub>FK</sub> + F̂<sub>D</sub>", "excitation per unit ζ<sub>a</sub>: Froude–Krylov + diffraction", "N/m, N·m/m"],
        ["D(ω)", "dynamic stiffness −ω²[M + A(ω)] + iω[B(ω) + B<sub>lin</sub>] + K", "N/m, N·m/rad"],
        ["RAO(ω) = Ξ̂/ζ<sub>a</sub>", "response amplitude operator", "m/m, deg/m"],
        ["φ<sub>j</sub>", "phase of ξ<sub>j</sub> relative to ζ(t) at O", "deg"],
      ];
      $("symTable").innerHTML = `<tr><th>Symbol</th><th>Meaning</th><th>Units</th></tr>` + rows.map((r) => `<tr><td>${r[0]}</td><td class="note">${r[1]}</td><td>${r[2]}</td></tr>`).join("");
      $("eqList").innerHTML = EQUATIONS;
    }
  }
  const tu = (d) => d.drawing.turbine.overhang;
  const EQUATIONS = `
    <p><b>(E1)</b> Equation of motion in the frequency domain: D(ω) Ξ̂ = ζ<sub>a</sub> F̂<sub>exc</sub>, with D(ω) = −ω²[M + A(ω)] + iω[B(ω) + B<sub>lin</sub>] + K. So RAO = Ξ̂/ζ<sub>a</sub> = D(ω)<sup>−1</sup> F̂<sub>exc</sub>.</p>
    <p><b>(E2)</b> Uncoupled 1-DOF approximation: Ξ̂<sub>j</sub> = ζ<sub>a</sub> F̂<sub>exc,j</sub> / D<sub>jj</sub>(ω). Valid only if the couplings D<sub>jk</sub> are negligible.</p>
    <p><b>(E3)</b> Back to the time domain: ξ<sub>j</sub>(t) = Re{Ξ̂<sub>j</sub> e<sup>iωt</sup>} = ζ<sub>a</sub>|RAO<sub>j</sub>| cos(ωt + φ<sub>j</sub>), φ<sub>j</sub> = atan2(Im RAO<sub>j</sub>, Re RAO<sub>j</sub>).</p>
    <p><b>(E4)</b> Natural period: Re{D<sub>jj</sub>} = 0 gives T<sub>j</sub> = 2π √[(M<sub>jj</sub> + A<sub>jj</sub>(ω<sub>j</sub>)) / K<sub>jj</sub>] ≈ 2π √[(M<sub>jj</sub> + A<sub>jj</sub>(0)) / K<sub>jj</sub>].</p>
    <p><b>(E5)</b> At resonance the response is limited by the damping: |RAO<sub>j</sub>(ω<sub>j</sub>)| ≈ |F̂<sub>exc,j</sub>| / (ω<sub>j</sub> [B<sub>jj</sub>(ω<sub>j</sub>) + B<sub>lin,jj</sub>]).</p>`;

  // ======================================================================
  //  HYDRODYNAMIC COEFFICIENTS
  // ======================================================================
  function renderCoefficients() {
    const j = state.coefDof, cpl = state.coefCoupling, ax = xAxisOpts();
    const keys = state.coefOverlay ? KEYS : [state.p];
    const ij = cpl ? [0, 4] : [j, j];
    const jF = cpl ? 4 : j;
    const col = (k, alt) => state.coefOverlay ? `var(--p-${k})` : alt;
    const mk = (getter, label, colr, dash, k) => ({ x: TG.map(xv), y: curves(k).R.map((r) => getter(r.c)), wrap: label.includes("∠"), color: col(k, colr), dash: state.coefOverlay ? ({ semisub: "", spar: "7 4", barge: "2 3" })[k] : dash, label: state.coefOverlay ? `${NAMES[k]} ${label}` : label, width: 2 });
    const pts = (getter, colr, k) => ({ x: models[k].T.map(xv), y: models[k].w.map((w) => getter(models[k].coeffs(w))), color: col(k, colr), points: true, r: 2.8 });
    const common = { ...ax, cursor: xv(state.T), bands: [...bandOpts(), ...(keys.includes("barge") ? irrBand("barge") : [])] };
    const lbl = (s) => cpl ? s + "₁₅" : s + SUBS[j] + SUBS[j];
    // added mass
    const gA = (c) => c.A[ij[0]][ij[1]], gB = (c) => c.Brad[ij[0]][ij[1]];
    const sA = [], sB = [], sF = [], sP = [];
    for (const k of keys) {
      sA.push(mk(gA, lbl("A"), "var(--dof1)", "", k)); sA.push(pts(gA, "var(--dof1)", k));
      sB.push(mk(gB, lbl("B") + " radiation", "var(--dof3)", "", k)); sB.push(pts(gB, "var(--dof3)", k));
      if (!state.coefOverlay && !cpl) sB.push(mk((c) => gB(c) + models[k].Blin[j][j], lbl("B") + " + linear damping (used in D)", "var(--ink)", "6 4", k));
      const fa = (c) => Math.hypot(c.Fexc.re[jF], c.Fexc.im[jF]), fp = (c) => Math.atan2(c.Fexc.im[jF], c.Fexc.re[jF]) * DEG;
      sF.push(mk(fa, `|F̂exc,${jF + 1}|`, "var(--dof5)", "", k));
      sF.push(pts(fa, "var(--dof5)", k));
      sP.push(mk(fp, `∠F̂exc,${jF + 1}`, "var(--dof5)", "", k));
      sP.push({ ...pts(fp, "var(--dof5)", k) });
    }
    const uA = cpl ? "kg·m" : unitA(j), uB = cpl ? "N·s" : unitB(j), uF = unitF(jF);
    $("capA").innerHTML = `Added mass ${cpl ? "A<sub>15</sub> (surge–pitch coupling)" : sym("A", `${j + 1}${j + 1}`)}(ω) in ${uA}`;
    $("capB").innerHTML = cpl ? `Radiation damping B<sub>15</sub>(ω) in ${uB} (B<sub>lin,15</sub> = 0)`
      : `Radiation damping ${sym("B", `${j + 1}${j + 1}`)}(ω) in ${uB}${state.coefOverlay ? "" : `; dashed: with the linear damping B<sub>lin,${j + 1}${j + 1}</sub> = ${fe(models[state.p].Blin[j][j], 3)}`}`;
    $("capF").innerHTML = `Excitation force per unit wave amplitude |F̂<sub>exc,${jF + 1}</sub>| in ${uF}`;
    $("capP").innerHTML = `Phase of F̂<sub>exc,${jF + 1}</sub> relative to ζ(t) at O (deg)`;
    PL.linePlot($("plotA"), { ...common, series: sA, yLabel: `A (${uA})`, yZero: !cpl });
    PL.linePlot($("plotB"), { ...common, series: sB, yLabel: `B (${uB})` });
    PL.linePlot($("plotF"), { ...common, series: sF, yLabel: `|F̂| (${uF})` });
    PL.linePlot($("plotP"), { ...common, series: sP, yLabel: "phase (deg)", yRange: [-185, 185], yTicks: [-180, -90, 0, 90, 180], fmtY: (v) => v.toFixed(1) + "°" });
    // cards
    const c = models[state.p].coeffs(TWO_PI / state.T);
    const card = (l, v, u, r = "") => `<div class="card"><div class="lbl">${l}</div><div class="val">${fe(v, 4)} <small>${u}</small></div><div class="ref">${r}</div></div>`;
    const bl = cpl ? 0 : models[state.p].Blin[j][j];
    $("coefCards").innerHTML = `<div class="card-group in"><div class="cg-title">${NAMES[state.p]} at T = ${state.T.toFixed(2)} s <span>(${DOFN[j]}${cpl ? ", coupling 1–5" : ""})</span></div><div class="cg-cards" style="--n:4">` +
      card(cpl ? "A₁₅" : `A${SUBS[j]}${SUBS[j]}`, gA(c), uA) + card(cpl ? "B₁₅ (radiation)" : `B${SUBS[j]}${SUBS[j]} (radiation)`, gB(c), uB, `+ B<sub>lin</sub> = ${fe(bl, 3)}`) +
      card(`|F̂exc,${jF + 1}|`, Math.hypot(c.Fexc.re[jF], c.Fexc.im[jF]), uF) +
      `<div class="card"><div class="lbl">∠F̂exc,${jF + 1}</div><div class="val">${(Math.atan2(c.Fexc.im[jF], c.Fexc.re[jF]) * DEG).toFixed(1)} <small>deg</small></div><div class="ref"></div></div></div></div>`;
    // notes, computed from the data
    const m = models[state.p], f3 = m.w.map((w) => { const cc = m.coeffs(w); return Math.hypot(cc.Fexc.re[2], cc.Fexc.im[2]); });
    let mins = [];
    for (let i = 1; i < f3.length - 1; i++) if (f3[i] < f3[i - 1] && f3[i] < f3[i + 1] && m.T[i] > 5) {
      // the semisub minimum between 10 and 20 s is the answer of Exercise 0 (question 5): hidden until it is answered
      const hide = !ex0Open && state.p === "semisub" && m.T[i] >= 10 && m.T[i] <= 20;
      mins.push(hide ? "a period between 10 and 20 s (shown after Exercise 0)" : m.T[i].toFixed(1));
    }
    const Bm = (jj) => { const b = m.w.map((w) => m.coeffs(w).Brad[jj][jj]); return b; };
    const bj = Bm(j), bmax = Math.max(...bj), imax = bj.indexOf(bmax);
    $("coefNotes").innerHTML = `
      <p><b>Trends.</b> The radiation damping B<sub>${j + 1}${j + 1}</sub> of the ${NAMES[state.p].toLowerCase()} peaks at T ≈ ${m.T[imax].toFixed(1)} s and tends to zero at long and at short periods: a body oscillating very slowly or very fast radiates almost no waves. The added mass varies much less and tends to A(0) at long periods.</p>
      <p><b>Heave excitation.</b> ${mins.length ? `|F̂<sub>exc,3</sub>| of the ${NAMES[state.p].toLowerCase()} has a local minimum at ${mins.map((s) => /^\d/.test(s) ? `T ≈ ${s} s` : s).join(" and at ")} (computed points, head waves): the pressure on the columns and on the pontoons or keel nearly cancel.` : `|F̂<sub>exc,3</sub>| has no marked minimum above 5 s for this platform.`} At long periods |F̂<sub>exc,3</sub>| approaches ρ g A<sub>wp</sub> = ${fe(m.rho * m.g * m.data.hydrostatics.Awp, 4)} N/m.</p>
      <p><b>Linear damping.</b> The equation of motion uses B(ω) + B<sub>lin</sub>, where B<sub>lin</sub> is the constant linear damping of the data files (lindrag: ${fe(m.Blin[0][0], 2)} N·s/m in the translations, ${fe(m.Blin[3][3], 2)} N·m·s/rad in the rotations, no couplings). It matters only near the resonances, where it limits the peaks (E5).</p>
      <p><b>Units.</b> Translations: A in kg, B in N·s/m, F̂ in N/m. Rotations: A in kg·m², B in N·m·s/rad, F̂ in N·m/m (all per metre of wave amplitude ζ<sub>a</sub>). Data: Nemoh, 50 periods (points); lines: makima interpolation in ω.</p>`;
  }

  // ======================================================================
  //  RAO
  // ======================================================================
  function renderRAO() {
    const j = state.raoDof, sc = raoScale(j), ax = xAxisOpts();
    const keys = state.raoOverlay ? KEYS : [state.p];
    const sM = [], sP = [], markers = [];
    const dash = { semisub: "", spar: "7 4", barge: "2 3" };
    for (const k of keys) {
      const cv = curves(k), colC = state.raoOverlay ? `var(--p-${k})` : `var(--dof${j + 1})`;
      const nm = state.raoOverlay ? NAMES[k] + " " : "";
      if (state.raoCoupled) {
        sM.push({ x: TG.map(xv), y: cv.R.map((r) => cabs(r.coupled, j) * sc), color: colC, label: nm + "coupled (E1)", width: 2.2, dash: state.raoOverlay ? dash[k] : "" });
        sP.push({ x: TG.map(xv), y: cv.R.map((r) => carg(r.coupled, j) * DEG), color: colC, label: nm + "coupled (E1)", width: 2, dash: state.raoOverlay ? dash[k] : "", wrap: true });
        sM.push({ x: models[k].T.map(xv), y: cv.Rn.map((r) => cabs(r.coupled, j) * sc), color: colC, points: true, r: 2.8 });
      }
      if (state.raoSingle) {
        const colS = state.raoOverlay ? `var(--p-${k})` : "var(--muted)";
        sM.push({ x: TG.map(xv), y: cv.R.map((r) => cabs(r.single, j) * sc), color: colS, label: nm + "1-DOF (E2)", width: 1.6, dash: "6 4" });
        sP.push({ x: TG.map(xv), y: cv.R.map((r) => carg(r.single, j) * DEG), color: colS, label: nm + "1-DOF (E2)", width: 1.4, dash: "6 4", wrap: true });
      }
      const o = cv.np[j];
      if (tnOpen && (!state.raoOverlay || k === state.p)) {   // natural periods: shown once Exercise 2 is answered
        if (o.Tconv >= 3 && o.Tconv <= 30) markers.push({ x: xv(o.Tconv), color: "var(--ink)", dash: "6 4", label: `T${SUBS[j]} (E4) ${o.Tconv.toFixed(1)} s` });
        if (o.Tcoupled >= 3 && o.Tcoupled <= 30) markers.push({ x: xv(o.Tcoupled), color: "var(--thrust)", dash: "2 3", label: `coupled ${o.Tcoupled.toFixed(1)} s` });
      }
    }
    const common = { ...ax, cursor: xv(state.T), markers, bands: [...bandOpts(), ...(keys.includes("barge") ? irrBand("barge") : [])] };
    $("capRaoM").innerHTML = `|RAO<sub>${j + 1}</sub>| ${DOFN[j]} (${raoUnit(j)}) · ${state.raoOverlay ? "three platforms" : NAMES[state.p]} · dots: the 50 computed periods`;
    $("capRaoP").innerHTML = `Phase φ<sub>${j + 1}</sub> (deg), relative to ζ(t) at O; φ &gt; 0: the motion leads the wave crest`;
    PL.linePlot($("plotRaoM"), { ...common, series: sM, yLabel: `|RAO${SUBS[j]}| (${raoUnit(j)})`, fmtY: (v) => fmt(v, 4) });
    PL.linePlot($("plotRaoP"), { ...common, series: sP, yLabel: "φ (deg)", yRange: [-185, 185], yTicks: [-180, -90, 0, 90, 180], fmtY: (v) => v.toFixed(1) + "°" });
    // cards at the selected T
    const m = models[state.p], r = m.rao(TWO_PI / state.T), za = state.H / 2;
    const c1 = [0, 2, 4].map((jj) => `<div class="card"><div class="lbl">|RAO${SUBS[jj]}| ${DOFN[jj]}</div><div class="val">${fmt(cabs(r.coupled, jj) * raoScale(jj), 3)} <small>${raoUnit(jj)}</small></div><div class="ref">φ${SUBS[jj]} = ${(carg(r.coupled, jj) * DEG).toFixed(1)}°</div></div>`).join("");
    const c2 = [0, 2, 4].map((jj) => `<div class="card"><div class="lbl">${DOFN[jj]}</div><div class="val">${fmt(za * cabs(r.coupled, jj) * raoScale(jj), 3)} <small>${ampUnit(jj)}</small></div><div class="ref">1-DOF: ${fmt(za * cabs(r.single, jj) * raoScale(jj), 3)} ${ampUnit(jj)}</div></div>`).join("");
    $("raoCards").innerHTML = `<div class="card-group in"><div class="cg-title">Coupled RAO at the selected T <span>(${NAMES[state.p]}, T = ${state.T.toFixed(2)} s)</span></div><div class="cg-cards" style="--n:3">${c1}</div></div>` +
      `<div class="card-group out"><div class="cg-title">Motion amplitudes ζ<sub>a</sub>|RAO<sub>j</sub>| <span>(H = ${state.H} m, ζ<sub>a</sub> = ${fmt(za)} m)</span></div><div class="cg-cards" style="--n:3">${c2}</div></div>`;
  }

  // ======================================================================
  //  NATURAL PERIODS
  // ======================================================================
  function inBand(T) { return T >= state.band[0] && T <= state.band[1]; }
  function openNatural() { tnOpen = true; $("tnResults").hidden = false; $("tnLocked").hidden = true; update(); }
  function renderNatural() {
    $("tnResults").hidden = !tnOpen; $("tnLocked").hidden = tnOpen;
    const k = state.p, m = models[k], cv = curves(k);
    let s = `<tr><th>DOF</th><th>M<sub>jj</sub></th><th>A<sub>jj</sub>(ω<sub>min</sub>) ≈ A<sub>jj</sub>(0)</th><th>K<sub>jj</sub></th><th>T<sub>j</sub> (E4) with A(ω<sub>min</sub>)</th><th>T<sub>j</sub> converged, A(2π/T<sub>j</sub>)</th><th>band ${state.band[0]}–${state.band[1]} s</th></tr>`;
    cv.np.forEach((o, j) => {
      const ext = (x, e) => `${x.toFixed(2)}${e ? '<span class="dim">*</span>' : ""}`;
      const anyIn = inBand(o.Tconv);
      s += `<tr><td>${j + 1} ${DOFN[j]}</td><td>${fe(o.Mjj, 4)} <span class="dim">${unitA(j)}</span></td><td>${fe(o.A0, 4)}</td><td>${fe(o.Kjj, 4)} <span class="dim">${unitK(j)}</span></td>` +
        `<td>${o.T0.toFixed(2)}</td><td>${ext(o.Tconv, o.extrapolated)}</td>` +
        `<td class="${anyIn ? "flag-in" : "flag-out"}">${anyIn ? "inside" : "outside"}</td></tr>`;
    });
    $("tnTable").innerHTML = s;
    const sp = k === "spar" ? ` For the spar, pitch about O has a large M<sub>55</sub> (it includes m z<sub>G</sub>² with z<sub>G</sub> = ${m.data.hydrostatics.COM[2].toFixed(1)} m), so (E4) gives ${cv.np[4].Tconv.toFixed(1)} s, while the coupled surge–pitch mode has ${cv.np[4].Tcoupled.toFixed(1)} s: the 1-DOF estimate about the SWL is misleading when M<sub>15</sub> = m z<sub>G</sub> is large.` : "";
    const yaw = k === "spar" ? ` The spar yaw period lies in the band, but head waves do not excite yaw (axisymmetric hull).` : "";
    $("tnNotes").innerHTML = `T in s. * Beyond 30 s (the longest computed period) A is held at its value at T = 30 s. Surge, sway and yaw periods are set by the mooring stiffness K<sub>m</sub> and are far above the wave band.${sp}${yaw}`;
    // E5
    let e = `<tr><th>DOF</th><th>T<sub>j</sub> (s)</th><th>|F̂<sub>exc,j</sub>(ω<sub>j</sub>)|</th><th>B<sub>jj</sub>(ω<sub>j</sub>)</th><th>B<sub>lin,jj</sub></th><th>(E5) |F̂|/(ω<sub>j</sub>[B<sub>jj</sub> + B<sub>lin,jj</sub>])</th><th>1-DOF |RAO<sub>j</sub>(ω<sub>j</sub>)|</th><th>coupled peak</th></tr>`;
    for (const j of [2, 4]) {
      const o = cv.np[j], wj = TWO_PI / o.Tconv;
      if (o.extrapolated) { e += `<tr><td>${DOFN[j]}</td><td>${o.Tconv.toFixed(2)}</td><td colspan="6" class="note">natural period beyond the data range (T &gt; 30 s)</td></tr>`; continue; }
      const r = m.rao(wj), c = r.c, F = Math.hypot(c.Fexc.re[j], c.Fexc.im[j]);
      const pk = cv.peaks[j];
      e += `<tr><td>${DOFN[j]}</td><td>${o.Tconv.toFixed(2)}</td><td>${fe(F, 4)} ${unitF(j)}</td><td>${fe(c.Brad[j][j], 4)} ${unitB(j)}</td><td>${fe(m.Blin[j][j], 3)}</td><td>${fmt(F / (wj * c.B[j][j]) * raoScale(j), 4)} ${raoUnit(j)}</td>` +
        `<td>${fmt(cabs(r.single, j) * raoScale(j), 4)} ${raoUnit(j)}</td><td>${pk ? fmt(pk.v * raoScale(j), 4) + " at " + pk.T.toFixed(2) + " s" : "–"}</td></tr>`;
    }
    $("e5Table").innerHTML = e;
  }

  // ======================================================================
  //  TIME DOMAIN
  // ======================================================================
  function renderTime() {
    const j = state.timeDof, m = models[state.p], wv = wave(), r = m.rao(wv.w);
    const sc = raoScale(j), amp = wv.zetaA * cabs(r.coupled, j) * sc, ph = carg(r.coupled, j), T = state.T;
    const t = []; for (let i = 0; i <= 600; i++) t.push(3 * T * i / 600);
    const zeta = t.map((tt) => wv.zetaA * Math.cos(wv.w * tt)), xi = t.map((tt) => amp * Math.cos(wv.w * tt + ph));
    const tCrest = ((-ph / wv.w) % T + T) % T + T;        // crest of xi in the second period
    const tc = anim.tt % (3 * T);
    PL.linePlot($("plotTime"), {
      xRange: [0, 3 * T], xLabel: "time t (s)", xName: "t (s)", yLabel: "ζ (m)", yLabelRight: `ξ${SUBS[j]} (${ampUnit(j)})`,
      yRange: [-1.25 * wv.zetaA, 1.25 * wv.zetaA], yRangeRight: [-1.25 * (amp || 1), 1.25 * (amp || 1)], cursor: tc,
      markers: [{ x: T, color: "var(--sea-line)", dash: "4 3", label: "ζ crest at O" }, { x: tCrest, color: `var(--dof${j + 1})`, dash: "4 3", label: `ξ${SUBS[j]} crest` }],
      series: [{ x: t, y: zeta, color: "var(--sea-line)", label: "ζ(t) at O", width: 2 }, { x: t, y: xi, color: `var(--dof${j + 1})`, label: `ξ${SUBS[j]}(t) ${DOFN[j]}`, width: 2.4, right: true }],
      fmtY: (v) => fmt(v, 3) + " m", fmtYR: (v) => fmt(v, 3) + " " + ampUnit(j), fmtX: (v) => v.toFixed(2) + " s",
    });
    $("capTime").innerHTML = `ζ(t) (left axis) and ξ<sub>${j + 1}</sub>(t) (right axis), three periods, coupled RAO (E1)`;
    const dt = ph / wv.w;
    const lead = Math.abs(ph * DEG) < 0.5 ? "in phase with" : ph > 0 ? "leads" : "lags";
    $("timeCards").innerHTML = `<div class="card-group in"><div class="cg-title">Complex amplitude <span>(${NAMES[state.p]}, T = ${T.toFixed(2)} s, H = ${state.H} m)</span></div><div class="cg-cards" style="--n:2">` +
      `<div class="card"><div class="lbl">Ξ̂${SUBS[j]} = ζa RAO${SUBS[j]}</div><div class="val" style="font-size:15px">${cplx(wv.zetaA * r.coupled.re[j] * sc, wv.zetaA * r.coupled.im[j] * sc, 4)} <small>${ampUnit(j)}</small></div><div class="ref">ζa = ${fmt(wv.zetaA)} m</div></div>` +
      `<div class="card"><div class="lbl">ω, T</div><div class="val" style="font-size:15px">${wv.w.toFixed(4)} <small>rad/s</small></div><div class="ref">T = ${T.toFixed(2)} s</div></div></div></div>` +
      `<div class="card-group out"><div class="cg-title">ξ${SUBS[j]}(t) = ${fmt(amp, 3)} cos(ωt ${ph < 0 ? "−" : "+"} ${Math.abs(ph * DEG).toFixed(1)}°)</div><div class="cg-cards" style="--n:3">` +
      `<div class="card"><div class="lbl">amplitude</div><div class="val">${fmt(amp, 3)} <small>${ampUnit(j)}</small></div><div class="ref">ζa |RAO${SUBS[j]}|</div></div>` +
      `<div class="card"><div class="lbl">phase φ${SUBS[j]}</div><div class="val">${(ph * DEG).toFixed(1)} <small>deg</small></div><div class="ref">${lead} the wave crest</div></div>` +
      `<div class="card"><div class="lbl">time shift of the crest</div><div class="val">${Math.abs(dt).toFixed(2)} <small>s</small></div><div class="ref">${ph > 0 ? "before" : "after"} the crest of ζ at O</div></div></div></div>`;
    drawAnimation();
  }

  /** Side view of the hull at TRUE scale (motions and waves not magnified); the free surface runs
   *  from the left to the right border. Two layers share one coordinate map (viewMap):
   *  a canvas underneath (sea, free surface, hull fill or pressure on the panels) and an SVG on
   *  top (hull at rest, hull edge, tower, labels, colour bar), so pressure and drawing line up. */
  function drawAnimation() {
    const k = state.p, d = window.WOEP_DATA[k], m = models[k], wv = wave(), r = m.rao(wv.w), svg = $("animSvg"), cv = $("animCanvas");
    const pts = d.drawing.silhouette.flat();
    const x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), zb = Math.min(...pts.map((p) => p[1]));
    const zTop = Math.max(d.drawing.freeboard, d.drawing.towerBase) + 22;          // hull and the base of the tower
    const v = viewMap(svg, x0 - 12, x1 + 12, zb - 8, zTop, { t: presOn() ? 40 : 24, r: presOn() ? 84 : 0 });
    const xLeft = -v.X(0) / v.sc, xRight = (v.W - v.X(0)) / v.sc;                // visible x range (equal scales)
    const tt = anim.tt, tau = ((tt / state.T) % 1 + 1) % 1;
    const mot = (j) => wv.zetaA * (r.coupled.re[j] * Math.cos(wv.w * tt) - r.coupled.im[j] * Math.sin(wv.w * tt));   // Re{Xi e^{iwt}}
    const s1 = mot(0), s3 = mot(2), th = mot(4);
    // Exact 2D rotation about O, used ONLY for drawing (the model is linear, small angles).
    const tf = (x, z) => [x * Math.cos(th) + z * Math.sin(th) + s1, -x * Math.sin(th) + z * Math.cos(th) + s3];
    const eta = (x) => wv.zetaA * Math.cos(wv.w * tt - wv.k * x);                // free surface, true scale
    // ---- canvas layer
    const dpr = window.devicePixelRatio || 1, W = v.W, H = v.H;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const surf = () => { for (let i = 0; i <= 160; i++) { const px = W * i / 160, x = xLeft + (xRight - xLeft) * i / 160; i ? g.lineTo(px, v.Y(eta(x))) : g.moveTo(px, v.Y(eta(x))); } };
    g.beginPath(); surf(); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fillStyle = cssVar("--sea"); g.fill();
    g.setLineDash([3, 4]); g.strokeStyle = cssVar("--muted"); g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, v.Y(0)); g.lineTo(W, v.Y(0)); g.stroke(); g.setLineDash([]);
    g.beginPath(); surf(); g.strokeStyle = cssVar("--sea-line"); g.lineWidth = 1.8; g.stroke();     // free surface, behind the hull
    g.fillStyle = cssVar("--steel");
    for (const poly of d.drawing.silhouette) { g.beginPath(); poly.forEach(([x, z], i) => { const [a, b] = tf(x, z); i ? g.lineTo(v.X(a), v.Y(b)) : g.moveTo(v.X(a), v.Y(b)); }); g.closePath(); g.fill(); }
    let st = null, vmax = 0;
    if (presOn()) {
      if (!pres.data[k]) loadPressure(k, () => { if (state.tab === "time") { drawAnimation(); timeNotes(); } });
      st = presState(k);
      if (st) {
        const P = pres.data[k];
        presOrder(P); vmax = presVmax(k, st);
        const fr = presFrame(k, st, tau, pres.comps, { s1, s3, th });
        const ct = Math.cos(th), sn = Math.sin(th);
        for (const p of P._order) {      // painter's order, back faces culled (side view from y < 0)
          g.beginPath();
          for (let q = 0; q < 3; q++) {
            const o = 9 * p + 3 * q, x = P.verts[o], z = P.verts[o + 2];
            const a = v.X(x * ct + z * sn + s1), b = v.Y(-x * sn + z * ct + s3);
            q ? g.lineTo(a, b) : g.moveTo(a, b);
          }
          g.closePath();
          const col = pcolor(fr.p[p], vmax);
          g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 0.6; g.fill(); g.stroke();
        }
      }
    }
    // ---- SVG layer: hull at rest (dashed), hull edge and tower, labels
    let s = "";
    for (const poly of d.drawing.silhouette) s += `<polygon points="${poly.map(([x, z]) => `${v.X(x).toFixed(1)},${v.Y(z).toFixed(1)}`).join(" ")}" fill="none" stroke="var(--muted)" stroke-dasharray="4 3" stroke-width="1"/>`;
    s += drawDevice(v, d, tf, { thin: true, noRotor: true, outline: true });
    s += `<circle cx="${v.X(0)}" cy="${v.Y(0)}" r="3" fill="var(--ink)"/>`;
    const lines = [`t/T = ${tau.toFixed(2)} · true scale (dashed: hull at rest)`,
      `surge ${fmt(mot(0), 3)} m · heave ${fmt(mot(2), 3)} m · pitch ${fmt(mot(4) * DEG, 3)}° · ζ(O) ${fmt(eta(0), 3)} m`];
    if (presOn()) lines.push(st ? `pressure: ${presLabel()} at T = ${st.T.toFixed(2)} s` : "loading the pressure data…");
    s += `<rect x="4" y="4" width="${Math.min(W - 8, 440)}" height="${8 + 15 * lines.length}" rx="5" fill="var(--panel)" opacity="0.85"/>`;
    lines.forEach((l, i) => { s += `<text x="10" y="${18 + 15 * i}" font-size="${i ? 11.5 : 12}" fill="${i ? "var(--muted)" : "var(--ink)"}">${l}</text>`; });
    if (st) {   // colour bar, symmetric scale (max over one period)
      const bw = 12, bx = W - 22, by0 = 18 + 15 * lines.length, by1 = H - 16;
      const lab = (val) => (vmax >= 1e4 ? (val / 1000).toFixed(1) + " kPa" : val.toFixed(0) + " Pa");
      let stops = ""; RDBU.slice().reverse().forEach((c, i) => { stops += `<stop offset="${i / (RDBU.length - 1)}" stop-color="rgb(${c.join(",")})"/>`; });
      s += `<defs><linearGradient id="pgrad" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient></defs>`;
      s += `<rect x="${bx - 62}" y="${by0 - 14}" width="80" height="${by1 - by0 + 30}" rx="5" fill="var(--panel)" opacity="0.85"/>`;
      s += `<rect x="${bx}" y="${by0}" width="${bw}" height="${by1 - by0}" fill="url(#pgrad)" stroke="var(--muted)"/>`;
      s += `<text x="${bx - 4}" y="${by0 + 8}" font-size="11" text-anchor="end">${lab(vmax)}</text><text x="${bx - 4}" y="${(by0 + by1) / 2 + 4}" font-size="11" text-anchor="end">0</text><text x="${bx - 4}" y="${by1}" font-size="11" text-anchor="end">${lab(-vmax)}</text>`;
    }
    svg.innerHTML = s;
    $("capAnim").innerHTML = `Side view of the ${NAMES[k].toLowerCase()} in surge, heave and pitch (coupled RAO), head waves from the left, true scale` +
      (presOn() ? `; colours: pressure on the near half of the wetted hull (Pa)` : "");
  }
  const presOn = () => pres.comps.inc || pres.comps.dif || pres.comps.rad || pres.comps.hs;
  function presLabel() {
    const n = { inc: "incident", dif: "diffraction", rad: "radiation", hs: "hydrostatic" };
    return Object.keys(n).filter((c) => pres.comps[c]).map((c) => n[c]).join(" + ");
  }
  /** Notes under the time-domain figures: the pressure components at the stored period. */
  function timeNotes() {
    const k = state.p, st = presOn() ? presState(k) : null;
    const rms = (arr) => { let s = 0; for (let i = 0; i < arr.length; i += 2) s += arr[i] * arr[i] + arr[i + 1] * arr[i + 1]; return Math.sqrt(s / (arr.length / 2)); };
    $("timeNotes").innerHTML = (st ? `<p><b>Pressure components</b> at T = ${st.T.toFixed(2)} s, H = ${state.H} m, RMS over the panels of the pressure amplitude: incident ${rms(st.a.inc).toFixed(0)} Pa, diffraction ${rms(st.a.dif).toFixed(0)} Pa, radiation ${rms(st.a.rad).toFixed(0)} Pa.</p>` : "") +
      `<p><b>Incident:</b> ρgζ<sub>a</sub> cosh k(h+z)/cosh kh · cos(ωt − kx), finite-depth k. <b>Diffraction</b> (per unit ζ<sub>a</sub>) and <b>radiation</b> (per unit velocity of surge, heave and pitch, multiplied by the velocity iωΞ̂<sub>j</sub>) come from Nemoh. Their normalisation was checked by integrating them over the panels: they reproduce A, B (to 3·10⁻⁴) and F̂<sub>D</sub> (to 10⁻⁶) (tools/inspect_data.m). <b>Hydrostatic</b> (off by default): −ρgz at the moved panel, much larger than the dynamic terms. Only the panels facing the viewer on the near half (y ≤ 0) are coloured; the hulls are symmetric about y = 0. The colour scale is symmetric and set by the largest value over one period.</p>`;
  }

  // ---------------------------------------------------------------- players
  function playerHTML(id, opts) {
    return `<button class="btn btn-small" data-act="play">▶ Play</button>` +
      `<input type="range" min="0" max="1" step="0.005" value="0" data-act="scrub" aria-label="time"><span class="tval" data-act="t">t/T = 0.00</span>` +
      `<label>speed <select data-act="speed"><option value="1">×1 (real time)</option><option value="2" selected>×2</option><option value="5">×5</option></select></label>`;
  }
  function buildPlayers() {
    for (const [id, o] of [["timePlayer", {}], ["cmpPlayer", {}]]) {
      const el = $(id); el.innerHTML = playerHTML(id, o);
      el.querySelector('[data-act="play"]').addEventListener("click", () => { anim.playing = !anim.playing; anim.last = 0; syncPlayers(); if (anim.playing) requestAnimationFrame(tick); });
      el.querySelector('[data-act="scrub"]').addEventListener("input", (e) => { anim.playing = false; anim.tt = +e.target.value * state.T; syncPlayers(); drawFrame(); });
      el.querySelector('[data-act="speed"]').addEventListener("change", (e) => { anim.speed = +e.target.value; syncPlayers(); });
    }
  }
  function syncPlayers() {
    const tau = ((anim.tt / state.T) % 1 + 1) % 1;
    for (const id of ["timePlayer", "cmpPlayer"]) {
      const el = $(id);
      el.querySelector('[data-act="play"]').textContent = anim.playing ? "❚❚ Pause" : "▶ Play";
      el.querySelector('[data-act="scrub"]').value = tau;
      el.querySelector('[data-act="t"]').textContent = `t/T = ${tau.toFixed(2)}`;
      el.querySelector('[data-act="speed"]').value = anim.speed;
    }
  }
  function tick(ts) {
    if (!anim.playing) return;
    if (anim.last) anim.tt += (ts - anim.last) / 1000 * anim.speed;
    anim.last = ts;
    drawFrame(); syncPlayers();
    requestAnimationFrame(tick);
  }
  function drawFrame() {
    if (state.tab === "time") renderTime();
    if (state.tab === "cmp") KEYS.forEach((k, i) => drawPressureCanvas($("cmpP" + i), k, true));
  }

  // ======================================================================
  //  PRESSURE
  // ======================================================================
  function loadPressure(k, cb) {
    if (pres.data[k]) { cb && cb(); return; }
    if (window.WOEP_PRESSURE && window.WOEP_PRESSURE[k]) { pres.data[k] = HY.createPressure(window.WOEP_PRESSURE[k]); cb && cb(); return; }
    (pres.loading[k] = pres.loading[k] || []).push(cb);
    if (pres.loading[k].length > 1) return;
    const sc = document.createElement("script");
    sc.src = `data/pressure_${k}.js`;
    sc.onload = () => { pres.data[k] = HY.createPressure(window.WOEP_PRESSURE[k]); pres.loading[k].forEach((f) => f && f()); pres.loading[k] = []; };
    sc.onerror = () => { $(state.tab === "cmp" ? "cmpWave" : "timeNotes").innerHTML = `<p class="msg error">Could not load data/pressure_${k}.js. Keep the data folder next to index.html.</p>`; };
    document.head.appendChild(sc);
  }
  /** Amplitudes at the stored period closest to the selected T, for the current H. Cached. */
  function presState(k) {
    const P = pres.data[k]; if (!P) return null;
    const m = models[k], iw = P.nearest(TWO_PI / state.T), w = P.w[iw];
    const key = `${iw}|${state.H}`;
    if (P._key === key) return P._st;
    const za = state.H / 2, r = m.rao(w);
    const Xi = { re: r.coupled.re.map((v) => v * za), im: r.coupled.im.map((v) => v * za) };
    const a = P.amplitudes(iw, za, Xi, m.h, m.g, m.rho);
    const st = { iw, w, T: TWO_PI / w, za, Xi, a, k: a.k };
    P._key = key; P._st = st;
    return st;
  }
  const RDBU = [[33, 102, 172], [103, 169, 207], [209, 229, 240], [247, 247, 247], [253, 219, 199], [239, 138, 98], [178, 24, 43]];
  function pcolor(v, vmax) {
    const t = Math.max(-1, Math.min(1, v / (vmax || 1))) * 0.5 + 0.5, f = t * (RDBU.length - 1), i = Math.min(RDBU.length - 2, Math.floor(f)), u = f - i;
    const c = RDBU[i].map((a, q) => Math.round(a + (RDBU[i + 1][q] - a) * u));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  /** Total pressure (Pa) on each panel at phase tau = t/T. mo = {s1, s3, th}: hull motion to use
   *  for the hydrostatic term (default: the motion at the stored period of st). */
  function presFrame(k, st, tau, comps, mo) {
    const P = pres.data[k], m = models[k], np = P.np, c = Math.cos(TWO_PI * tau), s = Math.sin(TWO_PI * tau);
    const mot = (j) => st.Xi.re[j] * c - st.Xi.im[j] * s;
    const s1 = mo ? mo.s1 : mot(0), s3 = mo ? mo.s3 : mot(2), th = mo ? mo.th : mot(4);
    const out = new Float64Array(np);
    for (let p = 0; p < np; p++) {
      let re = 0, im = 0;
      if (comps.inc) { re += st.a.inc[2 * p]; im += st.a.inc[2 * p + 1]; }
      if (comps.dif) { re += st.a.dif[2 * p]; im += st.a.dif[2 * p + 1]; }
      if (comps.rad) { re += st.a.rad[2 * p]; im += st.a.rad[2 * p + 1]; }
      let v = re * c - im * s;
      if (comps.hs) { const x = P.cen[3 * p], z = P.cen[3 * p + 2]; v += -m.rho * m.g * (-x * Math.sin(th) + z * Math.cos(th) + s3); }
      out[p] = v;
    }
    return { p: out, s1, s3, th };
  }
  function presMax(k, st, comps) {
    let mx = 0;
    for (let i = 0; i < 24; i++) { const f = presFrame(k, st, i / 24, comps); for (const v of f.p) mx = Math.max(mx, Math.abs(v)); }
    return mx;
  }
  /** Symmetric colour scale: max |p| over one period, cached per (period, H, components). */
  function presVmax(k, st) {
    const P = pres.data[k], key = P._key + JSON.stringify(pres.comps);
    if (!P._vmax || P._vmaxKey !== key) { P._vmax = presMax(k, st, pres.comps); P._vmaxKey = key; }
    return P._vmax;
  }
  // Side view: screen right = +x, screen up = +z, the viewer looks along +y (from y < 0).
  const SIDE = { r: [1, 0, 0], u: [0, 0, 1], v: [0, -1, 0] };
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /** Bounds of the projected hull and the drawing order of the visible panels (computed once). */
  function presOrder(P) {
    if (P._order) return;
    const pr = SIDE;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < P.verts.length; i += 3) { const q = [P.verts[i], P.verts[i + 1], P.verts[i + 2]]; const a = dot3(q, pr.r), b = dot3(q, pr.u); x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
    const order = []; for (let p = 0; p < P.np; p++) { const n = [P.nrm[3 * p], P.nrm[3 * p + 1], P.nrm[3 * p + 2]]; if (dot3(n, pr.v) > 0.02) order.push(p); }
    order.sort((a, b) => dot3([P.cen[3 * a], P.cen[3 * a + 1], P.cen[3 * a + 2]], pr.v) - dot3([P.cen[3 * b], P.cen[3 * b + 1], P.cen[3 * b + 2]], pr.v));
    P._bounds = [x0, x1, y0, y1]; P._order = order;
  }
  /** Compact pressure view of one platform (Compare tab). */
  function drawPressureCanvas(cv, k, small) {
    const P = pres.data[k]; if (!cv) return;
    const box = cv.parentElement, dpr = window.devicePixelRatio || 1;
    const W = box.clientWidth || 600, H = box.clientHeight || 400;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.font = "12px system-ui, sans-serif"; g.fillStyle = cssVar("--ink");
    if (!P) { g.fillText("Loading pressure data…", 20, 30); return; }
    if (!presOn()) { g.fillText("No pressure component selected (Time domain tab).", 20, 30); return; }
    const st = presState(k), comps = pres.comps, tau = ((anim.tt / state.T) % 1 + 1) % 1;
    const pr = SIDE, dot = dot3;
    presOrder(P);
    const [bx0, bx1, by0, by1] = P._bounds;
    const cbW = small ? 46 : 64, pad = 14;
    const zTop = Math.max(by1, 0) + Math.max(4, st.za * 1.6), zBot = by0 - 4;
    const xL = bx0 - 15, xR = bx1 + 15;
    const sc = Math.min((W - cbW - 2 * pad) / (xR - xL), (H - 2 * pad - 18) / (zTop - zBot));
    const ox = pad + ((W - cbW - 2 * pad) - sc * (xR - xL)) / 2, oy = pad + 18;
    const SX = (a) => ox + (a - xL) * sc, SY = (b) => oy + (zTop - b) * sc;
    const fr = presFrame(k, st, tau, comps);
    presVmax(k, st);
    let vmax = P._vmax;
    if (small) vmax = Math.max(...KEYS.map((kk) => (pres.data[kk] && pres.data[kk]._vmax) || 0)) || vmax;
    // free surface (true scale) along y = 0
    g.strokeStyle = cssVar("--sea-line"); g.lineWidth = 1.5; g.beginPath();
    for (let i = 0; i <= 80; i++) {
      const x = xL - 40 + (xR - xL + 80) * i / 80, z = st.za * Math.cos(TWO_PI * tau - st.k * x);
      const q = [x, 0, z], a = SX(dot(q, pr.r)), b = SY(dot(q, pr.u));
      i ? g.lineTo(a, b) : g.moveTo(a, b);
    }
    g.stroke();
    // panels (painter's order, back faces culled); motion at true scale, exact rotation for drawing only
    const ct = Math.cos(fr.th), stt = Math.sin(fr.th);
    const mv = (x, y, z) => [x * ct + z * stt + fr.s1, y, -x * stt + z * ct + fr.s3];
    for (const p of P._order) {
      g.beginPath();
      for (let q = 0; q < 3; q++) {
        const o = 9 * p + 3 * q, w = mv(P.verts[o], P.verts[o + 1], P.verts[o + 2]);
        const a = SX(dot(w, pr.r)), b = SY(dot(w, pr.u));
        q ? g.lineTo(a, b) : g.moveTo(a, b);
      }
      g.closePath();
      const col = pcolor(fr.p[p], vmax);
      g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 0.6; g.fill(); g.stroke();
    }
    // colour bar
    const cx = W - cbW + 8, cy0 = oy, cy1 = H - pad - 4, bw = 12;
    for (let i = 0; i <= 100; i++) { g.fillStyle = pcolor(vmax * (1 - 2 * i / 100), vmax); g.fillRect(cx, cy0 + (cy1 - cy0) * i / 100, bw, (cy1 - cy0) / 100 + 1); }
    g.strokeStyle = cssVar("--muted"); g.strokeRect(cx, cy0, bw, cy1 - cy0);
    g.fillStyle = cssVar("--ink"); g.font = (small ? 10 : 11.5) + "px system-ui, sans-serif";
    const lab = (v) => (Math.abs(vmax) >= 1e4 ? (v / 1000).toFixed(1) + " kPa" : v.toFixed(0) + " Pa");
    g.fillText(lab(vmax), cx - 2, cy0 - 4); g.fillText("0", cx + bw + 3, (cy0 + cy1) / 2 + 4); g.fillText(lab(-vmax), cx - 2, cy1 + 12 > H ? cy1 - 2 : cy1 + 12);
    g.fillText(`t/T = ${tau.toFixed(2)} · T = ${st.T.toFixed(2)} s · H = ${state.H} m`, pad, 14);
  }

  // ======================================================================
  //  COMPARE
  // ======================================================================
  function renderCompare() {
    const za = state.H / 2;
    $("cmpWave").innerHTML = `Using the global wave: T = ${state.T.toFixed(2)} s, H = ${state.H} m (ζ<sub>a</sub> = ${fmt(za)} m).`;
    let s = `<tr><th></th>${KEYS.map((k) => `<th>${NAMES[k]}</th>`).join("")}</tr>`;
    const row = (l, f) => `<tr><td>${l}</td>${KEYS.map((k) => `<td>${f(k)}</td>`).join("")}</tr>`;
    const R = {}; KEYS.forEach((k) => { R[k] = models[k].rao(TWO_PI / state.T); });
    const W = {}; KEYS.forEach((k) => { W[k] = HY.waveInfo(state.T, state.H, models[k].h, models[k].g); });
    s += row("water depth h", (k) => models[k].h + " m") + row("λ", (k) => W[k].lambda.toFixed(1) + " m") + row("kh", (k) => W[k].kh.toFixed(2));
    for (const j of [0, 2, 4]) s += row(`${DOFN[j]} amplitude`, (k) => `<b>${fmt(za * cabs(R[k].coupled, j) * raoScale(j), 3)}</b> ${ampUnit(j)}`);
    if (!tnOpen) s += `<tr><td>natural periods</td><td colspan="3" class="note">shown after Exercise 2 (Natural periods tab)</td></tr>`;
    else for (const j of [0, 2, 4]) s += row(`T${SUBS[j]} (E4) / coupled`, (k) => { const o = curves(k).np[j]; return `${o.T0.toFixed(1)} / ${o.Tcoupled.toFixed(1)} s`; });
    s += row("K₅₅", (k) => fe(models[k].K[4][4], 3) + " N·m/rad") + row(`M₅₅ + A₅₅(ω)`, (k) => fe(models[k].M[4][4] + R[k].c.A[4][4], 3) + " kg·m²") + row("|F̂exc,5(ω)|", (k) => fe(Math.hypot(R[k].c.Fexc.re[4], R[k].c.Fexc.im[4]), 3) + " N·m/m");
    $("cmpTable").innerHTML = s;
    [0, 2, 4].forEach((j, i) => {
      const svg = $("cmpBar" + i), Wd = Math.max(svg.clientWidth || 150, 120), Hh = svg.clientHeight || 210;
      svg.setAttribute("viewBox", `0 0 ${Wd} ${Hh}`);
      const vals = KEYS.map((k) => za * cabs(R[k].coupled, j) * raoScale(j)), mx = Math.max(...vals) || 1;
      const mt = 22, mb = 34, bw = (Wd - 20) / 3 * 0.6;
      let g = `<text x="${Wd / 2}" y="14" text-anchor="middle" font-size="12" font-weight="600">${DOFN[j]} (${ampUnit(j)})</text>`;
      vals.forEach((v, q) => {
        const x = 10 + (Wd - 20) / 3 * q + ((Wd - 20) / 3 - bw) / 2, h = (Hh - mt - mb) * v / mx;
        g += `<rect x="${x}" y="${Hh - mb - h}" width="${bw}" height="${h}" style="fill:var(--p-${KEYS[q]})"/><text x="${x + bw / 2}" y="${Hh - mb - h - 4}" font-size="11" text-anchor="middle">${fmt(v, 3)}</text>`;
        g += `<text x="${x + bw / 2}" y="${Hh - mb + 14}" font-size="11" text-anchor="middle">${NAMES[KEYS[q]]}</text>`;
      });
      g += `<line x1="6" x2="${Wd - 6}" y1="${Hh - mb}" y2="${Hh - mb}" stroke="var(--muted)"/>`;
      svg.innerHTML = g;
    });
    KEYS.forEach((k) => loadPressure(k, () => { if (presOn()) presVmax(k, presState(k)); KEYS.forEach((kk, ii) => drawPressureCanvas($("cmpP" + ii), kk, true)); }));
    KEYS.forEach((k, i) => drawPressureCanvas($("cmpP" + i), k, true));
    buildConclusions();
  }
  function buildConclusions() {
    if ($("conclBody").innerHTML) return;
    const qs = ["Which platform has the smallest pitch amplitude at T = 10 s, and why? Use K<sub>55</sub>, M<sub>55</sub> + A<sub>55</sub> and |F̂<sub>exc,5</sub>|.",
      "Which platform heaves most, and how does its heave natural period explain it?",
      "Which pressure component dominates on each hull at this period?",
      "Which platform would you choose for a site with long swell (T ≈ 15–20 s), and why?"];
    $("conclBody").innerHTML = qs.map((q, i) => `<label>${i + 1}. ${q}<textarea class="concl" data-i="${i}"></textarea></label>`).join("");
    $("conclBody").querySelectorAll("textarea").forEach((t) => {
      try { t.value = localStorage.getItem("woep-hd-concl-" + t.dataset.i) || ""; } catch (e) { /* storage unavailable */ }
      t.addEventListener("input", () => { try { localStorage.setItem("woep-hd-concl-" + t.dataset.i, t.value); } catch (e) { /* ignore */ } });
    });
  }

  // ======================================================================
  //  EXERCISE ENGINE
  // ======================================================================
  const exercises = [];
  /**
   * cfg = { el, title, lo, cases: [{label, value}], random: () => value, build: (value) => spec }
   * spec = { task, data (html), questions: [q], after: () => {html, questions} | null, side: (ex) => void }
   * q = { id, label, unit, type: "num" | "phase" | "choice", options, answer, tol, abs, hints: [], explain }
   * spec.lo (optional): objective line; spec.solution: () => html (optional): the worked solution shown
   *   in instructor mode; without it, the instructor box lists every question with its answer.
   * Instructor mode (index.html?instructor or index.html#instructor): a "Show solution" button in every
   *   exercise fills in the expected answers, marks the questions as solved and shows the solution.
   */
  function Exercise(cfg) {
    const ex = { cfg, value: cfg.cases[0].value, caseIdx: 0, qs: {}, spec: null, afterShown: false };
    const root = cfg.el;
    root.innerHTML = `<details class="exercise" open><summary>${cfg.title}</summary><div class="ex-body"><div class="ex-left"></div><div class="ex-right"></div><div class="sol"></div></div></details>`;
    const left = root.querySelector(".ex-left"), right = root.querySelector(".ex-right"), solBox = root.querySelector(".sol");
    ex.render = function () {
      ex.spec = cfg.build(ex.value);
      ex.qs = {}; ex.afterShown = false;
      const cases = cfg.cases.map((c, i) => `<button class="btn btn-small ${i === ex.caseIdx ? "sel" : "btn-ghost"}" data-c="${i}">${c.label}</button>`).join("") +
        (cfg.random ? `<button class="btn btn-small ${ex.caseIdx === -1 ? "sel" : "btn-ghost"}" data-c="rnd">New random case</button>` : "");
      left.innerHTML = `<div class="cases">${cases}</div>${ex.spec.lo ? `<p class="lo"><b>Objective:</b> ${ex.spec.lo}</p>` : ""}<p class="task">${ex.spec.task}</p>${ex.spec.data}` +
        (INSTRUCTOR ? `<p><button class="btn btn-small btn-ghost" data-a="sol">Show solution</button></p>` : "");
      const sb = left.querySelector('[data-a="sol"]');
      if (sb) sb.addEventListener("click", () => ex.showSolution());
      solBox.innerHTML = "";
      left.querySelectorAll("[data-c]").forEach((b) => b.addEventListener("click", () => {
        if (b.dataset.c === "rnd") { ex.value = cfg.random(); ex.caseIdx = -1; } else { ex.caseIdx = +b.dataset.c; ex.value = cfg.cases[ex.caseIdx].value; }
        ex.render();
      }));
      right.innerHTML = `<div class="qs"></div><div class="after"></div>`;
      ex.spec.questions.forEach((q) => addQuestion(right.querySelector(".qs"), q));
      if (ex.spec.side) ex.spec.side(ex);
      ex.stamp = cfg.stamp ? cfg.stamp() : "";
    };
    function addQuestion(container, q) {
      const st = { q, attempts: 0, done: false, hint: 0 };
      ex.qs[q.id] = st;
      // a choice with long options is shown as radio buttons (a closed drop-down would cut the text)
      const radio = q.type === "choice" && q.options.some((o) => o.replace(/<[^>]+>/g, "").length > 70);
      const div = document.createElement("div"); div.className = "q" + (radio ? " q-wide" : "");
      const input = radio
        ? `<span class="radios">${q.options.map((o, i) => `<label><input type="radio" name="${root.id}-${q.id}" value="${i}">${o}</label>`).join("")}</span>`
        : q.type === "choice"
        ? `<select><option value="">choose…</option>${q.options.map((o, i) => `<option value="${i}">${o}</option>`).join("")}</select>`
        : `<input type="number" step="any" inputmode="decimal">`;
      div.innerHTML = `<div class="q-row"><label>${q.label}${q.unit ? ` (${q.unit})` : ""}</label>${input}<button class="btn btn-small" data-a="check">Check</button>${q.hints && q.hints.length ? `<button class="btn btn-small btn-ghost" data-a="hint">Hint</button>` : ""}<span class="res"></span></div><div class="hints"></div><div class="expl"></div>`;
      container.appendChild(div);
      const inp = radio ? radioGroup(div) : div.querySelector("input, select"), res = div.querySelector(".res");
      if (q.onInput) inp.addEventListener("input", () => q.onInput(inp.value));
      div.querySelector('[data-a="check"]').addEventListener("click", () => {
        if (st.done) return;
        const raw = String(inp.value).replace(",", ".").trim();
        if (raw === "") { res.className = "res bad"; res.textContent = "enter a value"; return; }
        let ok;
        if (q.type === "choice") ok = +raw === q.answer;
        else if (q.type === "phase") ok = Math.abs(wrap180(+raw - q.answer)) <= (q.tol || 2);
        else ok = Math.abs(+raw - q.answer) <= Math.max((q.tol || 0.02) * Math.abs(q.answer), q.abs || 0);
        if (ok) finish(true);
        else {
          st.attempts++;
          if (st.attempts >= 3) finish(false);
          else { res.className = "res bad"; res.textContent = `✗ not correct${q.type === "choice" ? "" : q.type === "phase" ? " (±2°)" : ` (±${Math.round((q.tol || 0.02) * 100)} %)`}, attempt ${st.attempts} of 3`; }
        }
      });
      const hb = div.querySelector('[data-a="hint"]');
      if (hb) hb.addEventListener("click", () => {
        if (st.hint < q.hints.length) { div.querySelector(".hints").insertAdjacentHTML("beforeend", `<div class="hintbox"><b>Hint ${st.hint + 1}.</b> ${q.hints[st.hint]}</div>`); st.hint++; }
        if (st.hint >= q.hints.length) hb.disabled = true;
      });
      const ansOf = () => q.type === "choice" ? q.options[q.answer] : q.type === "phase" ? q.answer.toFixed(2) + "°" : fmtAns(q.answer) + (q.unit ? " " + q.unit : "");
      function finish(ok, byInstructor) {
        st.done = true; div.classList.add("done");
        const ans = ansOf();
        res.className = ok && !byInstructor ? "res ok" : "res shown";
        res.textContent = byInstructor ? `solution: ${ans}` : ok ? "✓ correct" : `answer: ${ans}`;
        div.querySelector(".expl").innerHTML = `<div class="explain ${ok && !byInstructor ? "" : "revealed"}">${ok || byInstructor ? "" : `<b>After three attempts.</b> The answer is ${ans}. `}${typeof q.explain === "function" ? q.explain() : q.explain || ""}</div>`;
        inp.disabled = true;
        if (q.onDone) q.onDone(ok);
        maybeAfter();
      }
      // instructor mode: type the expected answer and mark the question as solved
      st.solve = () => {
        if (st.done) return;
        if (q.type === "choice" && !(q.answer >= 0)) return;   // answer not known yet (e.g. pressure data still loading)
        inp.value = q.type === "choice" ? String(q.answer) : q.type === "phase" ? q.answer.toFixed(2) : String(+q.answer.toPrecision(4));
        if (q.onInput) q.onInput(inp.value);
        finish(true, true);
      };
      st.ansText = () => (q.type === "choice" && !(q.answer >= 0)) ? "not available yet (data loading)" : ansOf();
    }
    /** The radio buttons of one question, seen as a single input (value, disabled, events). */
    function radioGroup(div) {
      const rs = Array.from(div.querySelectorAll(".radios input"));
      return {
        get value() { const c = rs.find((r) => r.checked); return c ? c.value : ""; },
        set value(v) { rs.forEach((r) => { r.checked = r.value === String(v); }); },
        set disabled(d) { rs.forEach((r) => { r.disabled = d; }); },
        addEventListener(e, f) { rs.forEach((r) => r.addEventListener(e, f)); },
      };
    }
    function maybeAfter() {
      if (cfg.onComplete && ex.spec.questions.every((q) => ex.qs[q.id].done)) cfg.onComplete();
      if (ex.afterShown || !ex.spec.after) return;
      if (!ex.spec.questions.every((q) => ex.qs[q.id].done)) return;
      ex.afterShown = true;
      const a = ex.spec.after();
      const box = right.querySelector(".after");
      box.innerHTML = `<div class="reveal">${a.html}<div class="qs2"></div></div>`;
      (a.questions || []).forEach((q) => addQuestion(box.querySelector(".qs2"), q));
    }
    /** Instructor mode: solve every question (also the follow-up ones) and show the worked solution. */
    ex.showSolution = function () {
      for (let pass = 0; pass < 3; pass++) Object.values(ex.qs).forEach((st) => st.solve());
      const html = ex.spec.solution ? ex.spec.solution()
        : `<ol>${Object.values(ex.qs).map((st) => `<li>${st.q.label}: <b>${st.ansText()}</b></li>`).join("")}</ol>`;
      solBox.innerHTML = `<div class="solution"><h4>Solution</h4>${html}</div>`;
    };
    ex.refreshIfStale = function () { if (cfg.stamp && cfg.stamp() !== ex.stamp) ex.render(); };
    exercises.push(ex);
    ex.render();
    return ex;
  }
  const fmtAns = (v) => { const a = Math.abs(v); return a !== 0 && (a >= 1e4 || a < 1e-2) ? fe(v, 4) : (+v.toPrecision(4)).toString(); };
  const dataTable = (rows) => `<table class="datatable small-table">${rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td class="dim">${r[2] || ""}</td></tr>`).join("")}</table>`;

  // -------------------------------------------------------------- Exercise 0
  /** Reading the hydrodynamic coefficients (heave) in the Coefficients tab. Every answer from the data. */
  function buildEx0() {
    const T0 = 10, TL = 30, J = 2;                       // period of the readings, long period of question 4, heave
    Exercise({
      el: $("ex0"), title: "Exercise 0. Reading the hydrodynamic coefficients (heave)",
      cases: [{ label: `Heave, T = ${T0} s`, value: 0 }],
      stamp: () => state.band.join("-"),
      onComplete: () => { if (!ex0Open) { ex0Open = true; update(); } },   // reveal the minimum period in the notes
      build: () => {
        const ratio = {}, M33 = {}, A33 = {};
        for (const k of KEYS) { const c = models[k].coeffs(TWO_PI / T0); M33[k] = models[k].M[J][J]; A33[k] = c.A[J][J]; ratio[k] = A33[k] / M33[k]; }
        const OPTS3 = ["semisub", "spar", "barge"], smallest = OPTS3.reduce((a, b) => (ratio[b] < ratio[a] ? b : a));
        const m = models.semisub, B10 = m.coeffs(TWO_PI / T0).Brad[J][J], B30 = m.coeffs(TWO_PI / TL).Brad[J][J], rB = B30 / B10;
        const OPTS4 = ["much larger", "about the same", "much smaller"], a4 = rB < 0.5 ? 2 : rB > 2 ? 0 : 1;
        // minimum of |F_exc,3| between 10 and 20 s, on the interpolated curve of the plot (display grid)
        const cv = curves("semisub"), F3 = (c) => Math.hypot(c.Fexc.re[J], c.Fexc.im[J]);
        let iMin = -1;
        TG.forEach((T, i) => { if (T >= 10 && T <= 20 && (iMin < 0 || F3(cv.R[i].c) < F3(cv.R[iMin].c))) iMin = i; });
        const Tmin = TG[iMin];
        let iPt = -1;                                        // the same minimum at the computed points
        m.T.forEach((T, i) => { if (T >= 10 && T <= 20 && (iPt < 0 || F3(m.coeffs(m.w[i])) < F3(m.coeffs(m.w[iPt])))) iPt = i; });
        const Awp = (k) => models[k].data.hydrostatics.Awp, dSpar = Math.sqrt(4 * Awp("spar") / Math.PI);
        const pct = (r) => (100 * r).toFixed(0) + " %";
        return {
          lo: "D-LO1, D-LO2. Slides 24–25, equation D3.",
          task: `Select <b>heave</b> and type <b>T = ${T0} s</b> on the left. Read the cards and the plots of this tab, switch platform with the switch at the top, and answer. M₃₃ is the mass of the platform (data table).`,
          data: dataTable([["M₃₃ semisub", fe(M33.semisub), "kg"], ["M₃₃ barge", fe(M33.barge), "kg"], ["M₃₃ spar", fe(M33.spar), "kg"],
            ["wave band", `${state.band[0]}–${state.band[1]}`, "s"]]) + `<p class="hint">Tolerance ±2 % (±3 % for question 5).</p>`,
          questions: [
            { id: "rs", label: `Semisub: A₃₃ / M₃₃ at T = ${T0} s`, unit: "–", type: "num", answer: ratio.semisub,
              hints: ["A₃₃ is the first card; M₃₃ is in the data table. The ratio has no unit."],
              explain: `A₃₃ = ${fe(A33.semisub)} kg, M₃₃ = ${fe(M33.semisub)} kg: A₃₃/M₃₃ = ${fmtAns(ratio.semisub)}. The water moved by the columns and the pontoons weighs almost as much as the platform.` },
            { id: "rb", label: `Barge: A₃₃ / M₃₃ at T = ${T0} s`, unit: "–", type: "num", answer: ratio.barge,
              hints: ["A₃₃ is the first card; M₃₃ is in the data table. The ratio has no unit."],
              explain: `A₃₃ = ${fe(A33.barge)} kg, M₃₃ = ${fe(M33.barge)} kg: A₃₃/M₃₃ = ${fmtAns(ratio.barge)}. The barge pushes the water with a flat bottom of ${fe(Awp("barge"), 4)} m², so its added mass is about ${Math.round(ratio.barge)} times its mass.` },
            { id: "small", type: "choice", label: "Which platform has the smallest heave added mass relative to its mass?", options: OPTS3, answer: OPTS3.indexOf(smallest),
              hints: ["Heave added mass is the water pushed by the horizontal surfaces: compare the bottom areas."],
              explain: `A₃₃/M₃₃ at ${T0} s: semisub ${fmtAns(ratio.semisub)}, spar ${fmtAns(ratio.spar)}, barge ${fmtAns(ratio.barge)}. The heave added mass scales with the horizontal area that pushes the water: the spar's bottom is a ${dSpar.toFixed(0)} m disc deep below the surface, so its ratio is only ${pct(ratio.spar)}; the barge's flat bottom (${fe(Awp("barge"), 4)} m²) gives about twice its mass. Added mass is not a small correction.` },
            { id: "blong", type: "choice", label: `Semisub: the radiation damping B₃₃ at T = ${TL} s, compared with T = ${T0} s, is …`, options: OPTS4, answer: a4,
              hints: ["Look at the B₃₃ plot. A body that oscillates very slowly radiates almost no waves."],
              explain: `B₃₃ = ${fe(B30, 3)} N·s/m at ${TL} s against ${fe(B10, 3)} N·s/m at ${T0} s (${pct(rB)}). B → 0 at long periods (and at short periods): B is the energy carried away by the radiated waves (slide 25), and a body moving very slowly makes almost no waves.` },
            { id: "fmin", label: "Semisub: period of the minimum of |F̂<sub>exc,3</sub>| between 10 and 20 s", unit: "s", type: "num", answer: Tmin, tol: 0.03, abs: 0.4,
              hints: ["Bottom-left plot: read the period of the dip."],
              explain: `The minimum is at T ≈ ${Tmin.toFixed(1)} s on the interpolated curve (${m.T[iPt].toFixed(1)} s at the computed points), where |F̂<sub>exc,3</sub>| = ${fe(F3(cv.R[iMin].c), 3)} N/m. There the wave pressure on the columns and on the pontoons nearly cancel (see "Heave excitation" in the notes above).` },
          ],
          after: () => {
            const np = cv.np[J], pk = cv.peaks[J], Tn = np.Tconv;
            const cn = m.coeffs(TWO_PI / Tn), Fn = F3(cn), F10 = F3(m.coeffs(TWO_PI / T0)), Bl = m.Blin[J][J], Br = cn.Brad[J][J];
            return {
              html: `<b>Heave resonance of the semisub.</b>`,
              questions: [{ id: "peak", type: "choice", label: `The semisub heave natural period is about ${Tn.toFixed(1)} s, inside the wave band. Why is the heave RAO peak only about ${pk ? pk.v.toFixed(1) : "–"} m/m?`,
                options: ["The heave excitation almost vanishes near that period, and the linear damping limits the rest.", "The added mass is zero at resonance.", "Heave has no resonance."], answer: 0,
                explain: `Natural period (E4) T₃ = ${Tn.toFixed(1)} s${tnOpen ? "" : " (Exercise 2 computes it; the Natural periods tab opens after Exercise 2)"}; coupled RAO peak ${pk ? pk.v.toFixed(2) + " m/m at " + pk.T.toFixed(1) + " s" : "–"}. Near ${Tn.toFixed(0)} s, |F̂<sub>exc,3</sub>| = ${fe(Fn, 3)} N/m, against ${fe(F10, 3)} N/m at ${T0} s: the excitation almost vanishes, because the minimum of question 5 is close to the resonance. The linear damping B<sub>lin,33</sub> = ${fe(Bl, 3)} N·s/m is about ${(Bl / Br).toFixed(0)} times the radiation damping there (${fe(Br, 3)} N·s/m) and limits the rest (E5). The added mass is not zero (A₃₃ = ${fe(cn.A[J][J], 3)} kg).` }],
            };
          },
          solution: () => {
            const np = cv.np[J], pk = cv.peaks[J];
            return `<ol>
              <li>Heave, T = ${T0} s, Semisub: first card A₃₃ = ${fe(A33.semisub, 4)} kg; data table M₃₃ = ${fe(M33.semisub)} kg → <b>A₃₃/M₃₃ = ${fmtAns(ratio.semisub)}</b></li>
              <li>Switch to Barge: A₃₃ = ${fe(A33.barge, 4)} kg, M₃₃ = ${fe(M33.barge)} kg → <b>${fmtAns(ratio.barge)}</b></li>
              <li>Switch to Spar: A₃₃ = ${fe(A33.spar, 4)} kg → ratio ${fmtAns(ratio.spar)}: <b>${smallest}</b> (option ${OPTS3.indexOf(smallest) + 1})</li>
              <li>Semisub, B₃₃ plot (top right) or second card at T = ${TL} s: ${fe(B30, 3)} N·s/m against ${fe(B10, 3)} at ${T0} s → <b>${OPTS4[a4]}</b> (option ${a4 + 1})</li>
              <li>Semisub, |F̂<sub>exc,3</sub>| plot (bottom left): dip at <b>T ≈ ${Tmin.toFixed(1)} s</b> (${m.T[iPt].toFixed(1)} s at the points)</li>
              <li>Follow-up: T₃ ≈ ${np.Tconv.toFixed(1)} s, peak ${pk ? pk.v.toFixed(2) : "–"} m/m: <b>option 1</b>, excitation nearly zero near resonance + linear damping.</li></ol>`;
          },
        };
      },
    });
  }

  // -------------------------------------------------------------- Exercise 1
  function buildEx1() {
    Exercise({
      el: $("ex1"), title: "Exercise 1. RAO with the 1-DOF equation (E2), then the motion amplitude",
      cases: [{ label: "T = 10 s", value: { k: "semisub", j: 4, T: 10, H: 2 } }],
      random: () => ({ k: KEYS[Math.floor(Math.random() * 3)], j: [0, 2, 4][Math.floor(Math.random() * 3)], T: 6 + Math.floor(Math.random() * 23), H: 1 + Math.floor(Math.random() * 6) }),
      build: ({ k, j, T, H }) => {
        const m = models[k], w = TWO_PI / T, r = m.rao(w), c = r.c, sc = raoScale(j), za = H / 2;
        const jj = `${j + 1}${j + 1}`, S = SUBS[j] + SUBS[j];
        const D = { re: r.D.re[j][j], im: r.D.im[j][j] };
        const a1 = Math.hypot(r.single.re[j], r.single.im[j]) * sc, ac = Math.hypot(r.coupled.re[j], r.coupled.im[j]) * sc;
        const Fa = Math.hypot(c.Fexc.re[j], c.Fexc.im[j]);
        const rot = j >= 3, uR = raoUnit(j), uX = ampUnit(j);
        const coefRead = `A${S} = ${fe(c.A[j][j], 4)} ${unitA(j)}, B${S} = ${fe(c.Brad[j][j], 4)} and B<sub>lin,${jj}</sub> = ${fe(m.Blin[j][j], 3)} ${unitB(j)}, |F̂<sub>exc,${j + 1}</sub>| = ${fe(Fa, 4)} ${unitF(j)}`;
        const explRAO = `At T = ${T} s (Coefficients tab): ${coefRead}. D<sub>${jj}</sub> = −ω²(M<sub>${jj}</sub> + A<sub>${jj}</sub>) + K<sub>${jj}</sub> + iω(B<sub>${jj}</sub> + B<sub>lin,${jj}</sub>) = ${cplx(D.re, D.im)}, |D<sub>${jj}</sub>| = ${fe(Math.hypot(D.re, D.im))}. |RAO<sub>${j + 1}</sub>| = |F̂<sub>exc,${j + 1}</sub>| / |D<sub>${jj}</sub>| = ${fmt(a1, 4)} ${uR}${rot ? " (the ratio is in rad/m: × 180/π)" : ""}.
          <br>In MATLAB: <code class="ml">RAO = Fexc ./ (-w.^2.*(M+A) + 1i*w.*(B+Blin) + K);   % per unit zeta_a, e^{+iwt}</code>`;
        return {
          task: `${NAMES[k]}, ${DOFN[j]}, head waves, T = ${T} s, H = ${H} m.
            <br>1. Convert the period into the frequency ω.
            <br>2. In the <b>Hydrodynamic coefficients</b> tab (select ${DOFN[j]} and set T = ${T} s on the left) read A${S}, the radiation damping B${S}, the linear damping B<sub>lin,${jj}</sub> and |F̂<sub>exc,${j + 1}</sub>| at this period.
            <br>3. Compute |RAO<sub>${j + 1}</sub>| with (E2): RAO<sub>${j + 1}</sub> = F̂<sub>exc,${j + 1}</sub> / D<sub>${jj}</sub>(ω), D<sub>${jj}</sub> = −ω²(M<sub>${jj}</sub> + A<sub>${jj}</sub>) + iω(B<sub>${jj}</sub> + B<sub>lin,${jj}</sub>) + K<sub>${jj}</sub>.
            <br>4. Give the amplitude of ξ<sub>${j + 1}</sub> for H = ${H} m.`,
          data: dataTable([[`M${S}`, fe(m.M[j][j]), unitA(j)], [`K${S}`, fe(m.K[j][j]), unitK(j)], ["H", H, "m"]]) +
            `<p class="hint">Tolerance ±2 % (±0.5 % for ω).</p>`,
          questions: [
            { id: "w", label: "ω", unit: "rad/s", type: "num", answer: w, tol: 0.005,
              hints: ["ω = 2π/T."], explain: `ω = 2π/${T} = ${w.toFixed(5)} rad/s.` },
            { id: "a", label: `|RAO<sub>${j + 1}</sub>| (E2)`, unit: uR, type: "num", answer: a1,
              hints: [`Coefficients tab: choose ${DOFN[j]} and type T = ${T} s on the left; the cards give A${S}, B${S} (radiation, with B<sub>lin</sub> below it) and |F̂<sub>exc,${j + 1}</sub>|.`,
                `D<sub>${jj}</sub> is complex: real part K<sub>${jj}</sub> − ω²(M<sub>${jj}</sub> + A<sub>${jj}</sub>), imaginary part ω(B<sub>${jj}</sub> + B<sub>lin,${jj}</sub>). Only the moduli are needed: |RAO| = |F̂<sub>exc</sub>| / |D|.`,
                ...(rot ? ["The result is in rad/m: multiply by 180/π for deg/m."] : [])], explain: explRAO },
            { id: "x", label: `amplitude of ξ<sub>${j + 1}</sub> for H = ${H} m (E2)`, unit: uX, type: "num", answer: za * a1,
              hints: [`ζ<sub>a</sub> = H/2 = ${fmt(za)} m.`, `Amplitude = ζ<sub>a</sub> |RAO<sub>${j + 1}</sub>|.`],
              explain: `ζ<sub>a</sub> = H/2 = ${fmt(za)} m, so the amplitude is ${fmt(za)} × ${fmt(a1, 4)} = ${fmt(za * a1, 4)} ${uX}: the RAO is defined per unit wave <i>amplitude</i>, not per unit wave height.` },
          ],
          after: () => {
            const html = `<b>Coupled solution (E1)</b> of the full 6×6 system at the same T: |RAO<sub>${j + 1}</sub>| = <b>${fmt(ac, 4)} ${uR}</b>, amplitude ${fmt(za * ac, 4)} ${uX} (1-DOF: ${fmt(a1, 4)} ${uR}; ratio ${(ac / a1).toFixed(2)}).`;
            if (j === 2) return { html: html + ` For heave the coupling terms D<sub>13</sub> and D<sub>35</sub> are small, so (E2) is close to (E1) except near the resonances.`, questions: [] };
            const D15 = { re: r.D.re[0][4], im: r.D.im[0][4] };
            return {
              html,
              questions: [{ id: "mc", label: "Which terms of D(ω) explain the difference between (E2) and (E1)?", type: "choice",
                options: ["M₁₅, A₁₅ and B₁₅: the surge–pitch coupling about O", "K₃₅: heave–pitch coupling in the stiffness", "None: (E1) and (E2) are the same"], answer: 0,
                explain: `D<sub>15</sub> = −ω²(M<sub>15</sub> + A<sub>15</sub>) + iωB<sub>15</sub> (B<sub>lin,15</sub> = 0) = ${cplx(D15.re, D15.im, 3)}, with M<sub>15</sub> = m z<sub>G</sub> = ${fe(m.M[0][4], 4)} kg·m and A<sub>15</sub> = ${fe(c.A[0][4], 4)} kg·m. K<sub>35</sub> ≈ 0 for these symmetric hulls. The coupling exists because M, A and B are written about O at the SWL while the CoM and the centre of the added mass are not at O: surge and pitch cannot be solved separately.` }],
            };
          },
        };
      },
    });
  }

  // -------------------------------------------------------------- Exercise 2
  function buildEx2() {
    Exercise({
      el: $("ex2"), title: "Exercise 2. Natural period with (E4), and its position with respect to the wave band",
      cases: [{ label: "Semisub pitch", value: { k: "semisub", j: 4 } }, { label: "Semisub heave", value: { k: "semisub", j: 2 } }, { label: "Barge heave", value: { k: "barge", j: 2 } }, { label: "Spar pitch", value: { k: "spar", j: 4 } }],
      stamp: () => state.band.join("-"),
      onComplete: () => openNatural(),
      build: ({ k, j }) => {
        const m = models[k], cv = curves(k), o = cv.np[j], pk = cv.peaks[j];
        const inside = inBand(o.T1);
        const qs = [
          { id: "t0", label: `T${SUBS[j]} from (E4) with A${SUBS[j]}${SUBS[j]}(ω<sub>min</sub>)`, unit: "s", type: "num", answer: o.T0,
            hints: [`T = 2π √[(M + A)/K]. Read A${SUBS[j]}${SUBS[j]} in the Hydrodynamic coefficients tab: select ${DOFN[j]} and set T = 30 s on the left.`, `Units: kg (or kg·m²) over N/m (or N·m/rad) gives s².`],
            explain: `T${SUBS[j]} = 2π √[(${fe(o.Mjj)} + ${fe(o.A0)}) / ${fe(o.Kjj)}] = ${o.T0.toFixed(3)} s. The added mass is ${(100 * o.A0 / o.Mjj).toFixed(0)} % of the structural ${j === 4 ? "inertia" : "mass"}: neglecting it would give ${(TWO_PI * Math.sqrt(o.Mjj / o.Kjj)).toFixed(2)} s.` },
          { id: "t1", label: `T${SUBS[j]} after one iteration with A${SUBS[j]}${SUBS[j]}(2π/T${SUBS[j]})`, unit: "s", type: "num", answer: o.T1,
            hints: [`Set T = your first T${SUBS[j]} on the left and read A${SUBS[j]}${SUBS[j]} in the Hydrodynamic coefficients tab (above 30 s it is held at its T = 30 s value).`, "Then repeat (E4) with that A."],
            explain: `A${SUBS[j]}${SUBS[j]}(2π/${o.T0.toFixed(2)} s) = ${fe(o.A1)} → T${SUBS[j]} = ${o.T1.toFixed(3)} s (converged: ${o.Tconv.toFixed(3)} s${o.extrapolated ? ", A held at its T = 30 s value" : ""}). ` +
              (Math.abs(o.T1 / o.T0 - 1) > 0.05 ? `A large change: A${SUBS[j]}${SUBS[j]}(ω) varies strongly between T = 30 s and T${SUBS[j]}, so A(ω<sub>min</sub>) is not a good approximation here.` : "A small change: A depends weakly on ω in this range, so A(ω<sub>min</sub>) ≈ A(0) is a good approximation.") },
          { id: "band", label: `Is T${SUBS[j]} (after the iteration) inside the wave band ${state.band[0]}–${state.band[1]} s?`, type: "choice", options: ["inside the wave band", "outside the wave band"], answer: inside ? 0 : 1,
            explain: inside ? "Inside: waves with this period carry energy, so a large resonant response is likely. Its height is limited only by the damping (E5)." : "Outside: little wave energy at this period, which is the design goal for the pitch and heave periods of floating wind platforms." },
        ];
        if (pk) qs.push({ id: "pk", label: `Period of the peak of the coupled |RAO${SUBS[j]}| (read it in the RAO tab)`, unit: "s", type: "num", answer: pk.T, tol: 0.02,
          hints: ["Open the RAO tab, select the DOF and hover on the curve to read the period of the maximum."],
          explain: `The coupled peak is at ${pk.T.toFixed(2)} s (|RAO| = ${fmt(pk.v * raoScale(j), 4)} ${raoUnit(j)}); the coupled undamped eigen-period is ${o.Tcoupled.toFixed(2)} s. ${Math.abs(pk.T / o.Tconv - 1) < 0.03 ? "Close to (E4): the 1-DOF estimate works for this DOF." : "Not exactly at (E4): damping, couplings and the frequency dependence of the excitation move the peak."}` });
        return {
          task: `${NAMES[k]}, ${DOFN[j]}. Compute T${SUBS[j]} with (E4), approximating A${SUBS[j]}${SUBS[j]}(0) by the value at the longest computed period (T = 30 s), which you read in the Hydrodynamic coefficients tab. Then do one fixed-point iteration with A${SUBS[j]}${SUBS[j]} at ω = 2π/T${SUBS[j]}.`,
          data: dataTable([[`M${SUBS[j]}${SUBS[j]}`, fe(o.Mjj), unitA(j)], [`K${SUBS[j]}${SUBS[j]}`, fe(o.Kjj), unitK(j)]]) +
            (k === "spar" && j === 4 ? `<p class="hint">After the questions, compare (E4) with the coupled eigen-period in the Natural periods table.</p>` : ""),
          questions: qs,
          after: k === "spar" && j === 4 ? () => ({ html: `<b>Coupling.</b> The coupled undamped eigen-period of the spar pitch mode is <b>${o.Tcoupled.toFixed(2)} s</b>, against ${o.Tconv.toFixed(2)} s from (E4). About O at the SWL, M<sub>55</sub> includes m z<sub>G</sub>² with z<sub>G</sub> = ${m.data.hydrostatics.COM[2].toFixed(1)} m, and M<sub>15</sub> = m z<sub>G</sub> = ${fe(m.M[0][4], 3)} kg·m is large: the real pitch mode rotates about a point near the CoM, not about O. The RAO peak of the spar pitch lies beyond the computed range (T &gt; 30 s).`, questions: [] }) : null,
        };
      },
    });
  }

  // -------------------------------------------------------------- Exercise 3
  function buildEx3() {
    Exercise({
      el: $("ex3"), title: "Exercise 3. Back to the time domain with (E3)",
      cases: [{ label: "T = 30 s", value: { k: "semisub", T: 30 } }, { label: "T = 10 s", value: { k: "semisub", T: 10 } }],
      random: () => ({ k: KEYS[Math.floor(Math.random() * 3)], T: +(6 + Math.random() * 22).toFixed(1) }),
      build: ({ k, T }) => {
        const m = models[k], w = TWO_PI / T, r = m.rao(w), za = 0.5;
        const X = { re: za * r.coupled.re[4] * DEG, im: za * r.coupled.im[4] * DEG };
        const amp = Math.hypot(X.re, X.im), ph = Math.atan2(X.im, X.re) * DEG;
        const student = { a: NaN, p: NaN, showTrue: false };
        let svgEl = null;
        const draw = () => {
          if (!svgEl) return;
          const t = []; for (let i = 0; i <= 400; i++) t.push(2 * T * i / 400);
          const series = [{ x: t, y: t.map((tt) => za * Math.cos(w * tt)), color: "var(--sea-line)", label: "ζ(t) (m)", width: 1.8 }];
          if (isFinite(student.a)) series.push({ x: t, y: t.map((tt) => student.a * Math.cos(w * tt + (isFinite(student.p) ? student.p : 0) / DEG)), color: "var(--student)", label: "your ξ₅(t)", width: 2.2, dash: "6 3", right: true });
          if (student.showTrue) series.push({ x: t, y: t.map((tt) => amp * Math.cos(w * tt + ph / DEG)), color: "var(--dof5)", label: "correct ξ₅(t)", width: 2.2, right: true });
          const ymax = Math.max(amp, isFinite(student.a) ? Math.abs(student.a) : 0) * 1.25 || 1;
          PL.linePlot(svgEl, { xRange: [0, 2 * T], xLabel: "t (s)", xName: "t (s)", yLabel: "ζ (m)", yLabelRight: "ξ₅ (deg)", yRange: [-0.65, 0.65], yRangeRight: [-ymax, ymax], series, fmtX: (v) => v.toFixed(2) + " s" });
        };
        return {
          task: `${NAMES[k]}, head waves, T = ${T} s, H = 1 m (ζ<sub>a</sub> = 0.5 m). The coupled solution (E1) gives the complex pitch amplitude below (in degrees). Find the amplitude and the phase of ξ<sub>5</sub>(t) with (E3), and say whether pitch leads or lags the wave crest at O.`,
          data: dataTable([["ω", fe(w, 6), "rad/s"], ["Ξ̂<sub>5</sub> = ζ<sub>a</sub> RAO<sub>5</sub>", cplx(X.re, X.im, 5), "deg"]]) +
            `<p class="hint">Your curve (dashed) is drawn as you type; the correct one appears when you have answered.</p><svg class="ex3plot"></svg>`,
          side: () => { svgEl = $("ex3").querySelector(".ex3plot"); draw(); },
          questions: [
            { id: "a", label: "amplitude of ξ<sub>5</sub>(t)", unit: "deg", type: "num", answer: amp, onInput: (v) => { student.a = +String(v).replace(",", "."); draw(); },
              hints: ["The amplitude is the modulus |Ξ̂<sub>5</sub>| = √(Re² + Im²)."], explain: `|Ξ̂<sub>5</sub>| = ${amp.toFixed(4)}° = ζ<sub>a</sub> |RAO<sub>5</sub>| with |RAO<sub>5</sub>| = ${(amp / za).toFixed(4)} deg/m.`, onDone: () => { student.showTrue = true; draw(); } },
            { id: "p", label: "phase φ<sub>5</sub>", unit: "deg", type: "phase", answer: ph, onInput: (v) => { student.p = +String(v).replace(",", "."); draw(); },
              hints: ["φ<sub>5</sub> = atan2(Im Ξ̂<sub>5</sub>, Re Ξ̂<sub>5</sub>): mind the quadrant.", "ξ<sub>5</sub>(t) = Re{Ξ̂<sub>5</sub> e<sup>iωt</sup>} = Re Ξ̂ cos ωt − Im Ξ̂ sin ωt = |Ξ̂| cos(ωt + φ)."],
              explain: `φ<sub>5</sub> = atan2(${fe(X.im, 4)}, ${fe(X.re, 4)}) = ${ph.toFixed(2)}°. Note the sign in Re{Ξ̂ e<sup>iωt</sup>} = Re Ξ̂ cos ωt <b>−</b> Im Ξ̂ sin ωt.`, onDone: () => { student.showTrue = true; draw(); } },
            { id: "l", label: "Pitch, compared with the wave crest at O…", type: "choice", options: ["leads (its maximum comes before the crest)", "lags (its maximum comes after the crest)"], answer: ph > 0 ? 0 : 1,
              explain: `φ<sub>5</sub> ${ph > 0 ? "&gt;" : "&lt;"} 0: the maximum of ξ<sub>5</sub> occurs ${Math.abs(ph / DEG / w).toFixed(2)} s ${ph > 0 ? "before" : "after"} the crest passes O (Δt = |φ|/ω). Positive pitch means the tower top moves downwind.` },
          ],
        };
      },
    });
  }

  // -------------------------------------------------------------- Exercise 4
  function buildEx4() {
    const T = 10, H = 5, za = H / 2, w = TWO_PI / T;
    Exercise({
      el: $("ex4"), title: "Exercise 4. Three platforms in the same sea state (T = 10 s, H = 5 m)",
      cases: [{ label: "T = 10 s, H = 5 m", value: 0 }],
      build: () => {
        const R = {}; KEYS.forEach((k) => { R[k] = models[k].rao(w); });
        const wvs = HY.waveInfo(T, H, models.semisub.h, models.semisub.g);
        const pitch = KEYS.map((k) => za * cabs(R[k].coupled, 4) * DEG), least = pitch.indexOf(Math.min(...pitch));
        const qs = [
          { id: "lam", label: "λ for the semisub site (h = 100 m)", unit: "m", type: "num", answer: wvs.lambda, hints: ["Solve ω² = g k tanh(kh) for k (or check that kh is large and use λ = gT²/2π)."], explain: `k = ${wvs.k.toFixed(5)} rad/m, λ = ${wvs.lambda.toFixed(1)} m (deep water: ${wvs.lambdaDeep.toFixed(1)} m).` },
          { id: "kh", label: "kh for the semisub site", unit: "", type: "num", answer: wvs.kh, explain: `kh = ${wvs.kh.toFixed(2)} &gt; π: deep water at this period, so the depth does not matter for λ.` },
        ];
        for (const k of KEYS) for (const j of [0, 2, 4]) {
          const v = za * cabs(R[k].coupled, j) * raoScale(j);
          qs.push({ id: k + j, label: `${NAMES[k]}: ${DOFN[j]} amplitude`, unit: ampUnit(j), type: "num", answer: v, abs: 0.002,
            hints: ["Read |RAO| in the RAO tab at T = 10 s (or press Set T = 10 s, H = 5 m), then multiply by ζ<sub>a</sub> = 2.5 m."],
            explain: `ζ<sub>a</sub>|RAO${SUBS[j]}| = 2.5 × ${fmt(cabs(R[k].coupled, j) * raoScale(j), 4)} = ${fmt(v, 4)} ${ampUnit(j)} (coupled, E1).` });
        }
        for (const k of KEYS) { const o = curves(k).np[4]; qs.push({ id: "t5" + k, label: `${NAMES[k]}: T₅ from (E4) with A₅₅(ω<sub>min</sub>)`, unit: "s", type: "num", answer: o.T0, hints: ["Apply (E4) as in Exercise 2. Set T = 30 s on the left: the table above then gives K₅₅ and M₅₅ + A₅₅ at T = 30 s for each platform."], explain: `T₅ = ${o.T0.toFixed(2)} s (coupled eigen-period ${o.Tcoupled.toFixed(2)} s). See the Natural periods tab.` }); }
        qs.push({ id: "least", label: "Which platform pitches least at T = 10 s?", type: "choice", options: KEYS.map((k) => NAMES[k]), answer: least,
          explain: () => `<table class="datatable small-table"><tr><th></th><th>K₅₅</th><th>M₅₅ + A₅₅</th><th>|F̂exc,5|</th><th>|F̂₅|/|D₅₅| (E2)</th><th>coupled</th></tr>` +
            KEYS.map((k) => { const c = R[k].c; return `<tr><td>${NAMES[k]}</td><td>${fe(models[k].K[4][4], 3)}</td><td>${fe(models[k].M[4][4] + c.A[4][4], 3)}</td><td>${fe(Math.hypot(c.Fexc.re[4], c.Fexc.im[4]), 3)}</td><td>${fmt(cabs(R[k].single, 4) * DEG, 3)} deg/m</td><td>${fmt(cabs(R[k].coupled, 4) * DEG, 3)} deg/m</td></tr>`; }).join("") +
            `</table>T = 10 s is well below the pitch natural period of all three (20 to 51 s), on the high-frequency side of the resonance, so the response is controlled by inertia: |RAO₅| ≈ |F̂<sub>exc,5</sub>| / (ω²(M₅₅ + A₅₅)). The ${NAMES[KEYS[least]].toLowerCase()} combines a moderate excitation with a large inertia. The spar has the largest inertia but its surge–pitch coupling raises its pitch well above the 1-DOF value.` });
        qs.push({ id: "pdom", label: "In the pressure views (Time domain and Compare tabs), which component has the largest amplitude on the hull at T = 10 s?", type: "choice", options: ["incident", "diffraction", "radiation"], answer: -1,
          explain: () => pressureSummary() });
        return {
          task: `Same regular wave for all three platforms: T = 10 s, H = 5 m (ζ<sub>a</sub> = 2.5 m), head waves. Check λ and kh, fill in the motion amplitudes (coupled) and the pitch natural periods, then compare. Use the RAO and Natural periods tabs and the pressure views (Time domain tab: tick one component at a time).`,
          data: `<p class="hint">Tolerance ±2 % (at least ±0.002). The table above this exercise shows the same quantities for the wave selected on the left: press <b>Set T = 10 s, H = 5 m</b> to use it.</p>`,
          questions: qs,
          side: () => { KEYS.forEach((k) => loadPressure(k, () => setPdomAnswer())); setPdomAnswer(); },
        };
      },
    });
    function rmsAt(k) {
      const P = pres.data[k]; if (!P) return null;
      const m = models[k], iw = P.nearest(w), r = m.rao(P.w[iw]);
      const Xi = { re: r.coupled.re.map((v) => v * za), im: r.coupled.im.map((v) => v * za) };
      const a = P.amplitudes(iw, za, Xi, m.h, m.g, m.rho);
      const rms = (arr) => { let s = 0; for (let i = 0; i < arr.length; i += 2) s += arr[i] * arr[i] + arr[i + 1] * arr[i + 1]; return Math.sqrt(s / (arr.length / 2)); };
      return { T: TWO_PI / P.w[iw], v: [rms(a.inc), rms(a.dif), rms(a.rad)] };
    }
    function setPdomAnswer() {
      const ex = exercises.find((e) => e.cfg.el === $("ex4")); if (!ex || !ex.qs.pdom) return;
      const all = KEYS.map(rmsAt); if (all.some((x) => !x)) return;
      const sum = [0, 1, 2].map((c) => all.reduce((s, x) => s + x.v[c], 0));
      ex.qs.pdom.q.answer = sum.indexOf(Math.max(...sum));
    }
    function pressureSummary() {
      const all = KEYS.map(rmsAt);
      if (all.some((x) => !x)) return "Pressure data still loading.";
      return `RMS over the panels of the pressure amplitude (Pa) at T = ${all[0].T.toFixed(2)} s, H = 5 m: ` + KEYS.map((k, i) => `${NAMES[k]}: incident ${all[i].v[0].toFixed(0)}, diffraction ${all[i].v[1].toFixed(0)}, radiation ${all[i].v[2].toFixed(0)}`).join("; ") +
        `. At T = 10 s the wavelength (156 m) is long compared with the columns and the spar, so the hull disturbs the wave little and the incident pressure dominates; the barge, wider and heaving close to its resonance, has larger diffraction and radiation parts.`;
    }
  }

  // ======================================================================
  //  START
  // ======================================================================
  function about() {
    const d = window.WOEP_DATA.semisub.meta;
    $("aboutData").innerHTML = `<p>Data: Nemoh panel-method results (A, B, F̂<sub>exc</sub>, pressures) and the mass and stiffness matrices of the three platforms of the course, exported from Semisub.mat, Spar.mat, Barge.mat on ${d.exported} by tools/export_data.m. Nemoh: A. Babarit and G. Delhommeau (2015), Theoretical and numerical aspects of the open source BEM solver NEMOH, Proc. 11th European Wave and Tidal Energy Conference (EWTEC), Nantes.</p>
      <p>Time convention e<sup>+iωt</sup> (the Nemoh data, in e<sup>−iωt</sup>, are complex-conjugated). Head waves only (β = 0). 50 periods from 3 to 30 s; in between, modified Akima interpolation in ω (as MATLAB makima; H. Akima (1970), J. ACM 17(4), 589–602). Outside the range the coefficients are held constant and this is flagged.</p>
      <p>Dispersion relation ω² = g k tanh kh (e.g. O. M. Faltinsen (1990), Sea Loads on Ships and Offshore Structures, Cambridge University Press). Drawing dimensions of freeboard and turbine: reference designs of the Hydrostatics Lab.</p>`;
    $("foot").innerHTML = `Floating Wind Hydrodynamics Lab <b>v${VERSION}</b>. Linear potential flow, regular head waves. Wind and Ocean Energy Plants, exercise on offshore structures. Runs entirely in your browser. Code: MIT licence; teaching content: CC BY 4.0. <span class="brand-foot">Developed by <a href="https://morenergylab.polito.it/" target="_blank" rel="noopener noreferrer" class="brand-foot" title="MOREnergy Lab website (opens in a new tab)"><img src="img/logo-more.png" alt="MOREnergy Lab"> MOREnergy Lab</a>, Politecnico di Torino.</span>`;
  }
  buildControls();
  about();
  buildEx0(); buildEx1(); buildEx2(); buildEx3(); buildEx4();
  update();
})();
