/* ==========================================================================
 *  hydro.js  -  numerics of the Floating Wind Hydrodynamics Lab
 * ==========================================================================
 *
 *  This file contains ONLY the numerics (no graphics, no page access), so it can be
 *  read side by side with the slides and tested on its own (tools/test_solver.html).
 *
 *  Conventions (as in the slides)
 *    - Earth-fixed frame, origin O at the still water level (SWL) on the platform axis,
 *      x downwind = direction of the waves (head waves, heading beta = 0), z up.
 *    - DOF j = 1..6: surge, sway, heave, roll, pitch, yaw (index 0..5 in the code).
 *    - Wave elevation at O: zeta(t) = zeta_a cos(w t) = Re{zeta_a e^{+i w t}}, H = 2 zeta_a.
 *    - Every complex amplitude uses e^{+i w t}. The exported data are already converted
 *      (tools/export_data.m conjugates the Nemoh data, which use e^{-i w t}).
 *    - Damping: radiation damping B(w) from Nemoh plus the constant linear damping
 *      B_lin of the original model (hydro.lindrag). Both enter the equation of motion.
 *
 *  Equations
 *    (E1) D(w) Xi = zeta_a F_exc,  D(w) = -w^2 [M + A(w)] + i w [B(w) + B_lin] + K
 *         RAO(w) = Xi / zeta_a = D(w)^-1 F_exc   (m/m, rad/m)
 *    (E2) 1-DOF: RAO_j = F_exc,j / D_jj(w)
 *    (E3) xi_j(t) = zeta_a |RAO_j| cos(w t + phi_j), phi_j = atan2(Im RAO_j, Re RAO_j)
 *    (E4) T_j = 2 pi sqrt[(M_jj + A_jj(w_j)) / K_jj] ~ 2 pi sqrt[(M_jj + A_jj(0)) / K_jj]
 *    (E5) |RAO_j(w_j)| ~ |F_exc,j| / (w_j [B_jj + B_lin,jj])
 *
 *  Interpolation in w: modified Akima ("makima"), the same algorithm as MATLAB
 *  interp1(..., 'makima'): shape-preserving, no overshoot on flat parts, C1.
 *  Outside the data range [w_min, w_max] the coefficients are held constant at the
 *  end values and every result carries a flag (`extrapolated`) so the page can say so.
 *
 *  Units: SI everywhere in this file (m, kg, N, s, rad).
 * ========================================================================== */

(function (root) {
  "use strict";

  const DOF = ["surge", "sway", "heave", "roll", "pitch", "yaw"];

  // ------------------------------------------------------------------ waves
  /** Finite-depth dispersion relation w^2 = g k tanh(k h), solved for k by Newton iteration. */
  function wavenumber(w, h, g) {
    let k = Math.max(w * w / g, w / Math.sqrt(g * h));
    for (let it = 0; it < 100; it++) {
      const th = Math.tanh(k * h);
      const f = g * k * th - w * w;
      const df = g * th + g * k * h * (1 - th * th);
      const dk = f / df;
      k -= dk;
      if (Math.abs(dk) < 1e-15 * k) break;
    }
    return k;
  }

  /** Regular-wave quantities from T (s), H (m) and the water depth h (m). */
  function waveInfo(T, H, h, g) {
    const w = 2 * Math.PI / T, k = wavenumber(w, h, g);
    return { T, H, zetaA: H / 2, f: 1 / T, w, k, lambda: 2 * Math.PI / k, kh: k * h,
             lambdaDeep: g * T * T / (2 * Math.PI) };
  }

  // ---------------------------------------------------- makima interpolation
  /** Slopes of the modified Akima interpolant (same as MATLAB makima). x ascending. */
  function makimaSlopes(x, y) {
    const n = x.length, d = new Array(n - 1);
    for (let i = 0; i < n - 1; i++) d[i] = (y[i + 1] - y[i]) / (x[i + 1] - x[i]);
    if (n === 2) return [d[0], d[0]];
    const d0 = 2 * d[0] - d[1], dm1 = 2 * d0 - d[0];
    const dn = 2 * d[n - 2] - d[n - 3], dn1 = 2 * dn - d[n - 2];
    const e = [dm1, d0, ...d, dn, dn1];                     // length n + 3
    const wt = new Array(n + 2);
    for (let k = 0; k < n + 2; k++) wt[k] = Math.abs(e[k + 1] - e[k]) + Math.abs((e[k] + e[k + 1]) / 2);
    const s = new Array(n);
    for (let i = 0; i < n; i++) {
      const w1 = wt[i], w2 = wt[i + 2], d1 = e[i + 1], d2 = e[i + 2];
      const ww = w1 + w2;
      s[i] = ww === 0 ? (d1 + d2) / 2 : (w2 / ww) * d1 + (w1 / ww) * d2;
    }
    return s;
  }

  /** Locate xq in the ascending grid x: interval index k and the Hermite basis values. */
  function hermiteBasis(x, xq) {
    const n = x.length;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (x[mid] <= xq) lo = mid; else hi = mid; }
    const h = x[lo + 1] - x[lo], t = (xq - x[lo]) / h, t2 = t * t, t3 = t2 * t;
    return { k: lo, h00: 2 * t3 - 3 * t2 + 1, h10: (t3 - 2 * t2 + t) * h, h01: -2 * t3 + 3 * t2, h11: (t3 - t2) * h };
  }

  /** A set of series y_s(x) on the same grid, interpolated together. */
  function makeInterpolant(x, series) {
    const slopes = series.map((y) => makimaSlopes(x, y));
    return {
      x, series, slopes,
      /** values of every series at xq (held constant outside the grid) */
      at(xq) {
        const n = x.length, out = new Array(series.length);
        if (xq <= x[0]) { for (let s = 0; s < series.length; s++) out[s] = series[s][0]; return out; }
        if (xq >= x[n - 1]) { for (let s = 0; s < series.length; s++) out[s] = series[s][n - 1]; return out; }
        const b = hermiteBasis(x, xq), k = b.k;
        for (let s = 0; s < series.length; s++) {
          const y = series[s], m = slopes[s];
          out[s] = b.h00 * y[k] + b.h10 * m[k] + b.h01 * y[k + 1] + b.h11 * m[k + 1];
        }
        return out;
      },
    };
  }

  // ------------------------------------------------------- complex 6x6 solve
  /** Solve the complex system (Ar + i Ai) x = (br + i bi) by Gaussian elimination with
   *  partial pivoting (no matrix inversion). Matrices are arrays of rows. */
  function solveComplex(Ar, Ai, br, bi) {
    const n = br.length;
    const R = Ar.map((r) => r.slice()), I = Ai.map((r) => r.slice());
    const xr = br.slice(), xi = bi.slice();
    for (let c = 0; c < n; c++) {
      let p = c, best = -1;
      for (let r = c; r < n; r++) { const m = Math.hypot(R[r][c], I[r][c]); if (m > best) { best = m; p = r; } }
      if (best === 0) throw new Error("singular matrix");
      if (p !== c) {
        [R[p], R[c]] = [R[c], R[p]]; [I[p], I[c]] = [I[c], I[p]];
        [xr[p], xr[c]] = [xr[c], xr[p]]; [xi[p], xi[c]] = [xi[c], xi[p]];
      }
      const pr = R[c][c], pi = I[c][c], pd = pr * pr + pi * pi;
      for (let r = c + 1; r < n; r++) {
        // factor = a_rc / a_cc
        const fr = (R[r][c] * pr + I[r][c] * pi) / pd, fi = (I[r][c] * pr - R[r][c] * pi) / pd;
        if (fr === 0 && fi === 0) continue;
        for (let k = c; k < n; k++) {
          R[r][k] -= fr * R[c][k] - fi * I[c][k];
          I[r][k] -= fr * I[c][k] + fi * R[c][k];
        }
        xr[r] -= fr * xr[c] - fi * xi[c];
        xi[r] -= fr * xi[c] + fi * xr[c];
      }
    }
    for (let r = n - 1; r >= 0; r--) {
      let sr = xr[r], si = xi[r];
      for (let k = r + 1; k < n; k++) { sr -= R[r][k] * xr[k] - I[r][k] * xi[k]; si -= R[r][k] * xi[k] + I[r][k] * xr[k]; }
      const dr = R[r][r], di = I[r][r], dd = dr * dr + di * di;
      xr[r] = (sr * dr + si * di) / dd; xi[r] = (si * dr - sr * di) / dd;
    }
    return { re: xr, im: xi };
  }

  /** Real determinant (small matrices), Gaussian elimination with partial pivoting. */
  function det(A) {
    const n = A.length, M = A.map((r) => r.slice());
    let d = 1;
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (M[p][c] === 0) return 0;
      if (p !== c) { [M[p], M[c]] = [M[c], M[p]]; d = -d; }
      d *= M[c][c];
      for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k < n; k++) M[r][k] -= f * M[c][k]; }
    }
    return d;
  }

  // ---------------------------------------------------------------- model
  const mat6 = (row36) => [0, 1, 2, 3, 4, 5].map((r) => row36.slice(6 * r, 6 * r + 6));

  /** Build a model object from the exported data of one platform (window.WOEP_DATA.x). */
  function createModel(data) {
    const w = data.w, Nw = w.length;
    const col = (rows, j) => rows.map((r) => r[j]);
    const series = [];
    for (let j = 0; j < 36; j++) series.push(col(data.A, j));          // 0..35   A
    for (let j = 0; j < 36; j++) series.push(col(data.B, j));          // 36..71  B_rad
    for (const F of [data.Fexc, data.Ffk, data.Fd]) {                  // 72..107 F re, im
      for (let j = 0; j < 6; j++) series.push(col(F.re, j));
      for (let j = 0; j < 6; j++) series.push(col(F.im, j));
    }
    const ip = makeInterpolant(w, series);
    const wMin = w[0], wMax = w[Nw - 1];

    const model = {
      data, name: data.name, h: data.h, rho: data.rho, g: data.g,
      w, T: data.T, wMin, wMax, TMin: 2 * Math.PI / wMax, TMax: 2 * Math.PI / wMin,
      M: data.M, K: data.K, Khs: data.Khs, Kg: data.Kg, Km: data.Km, Bv: data.Bv, Blin: data.Bv,

      /** Coefficients at frequency wq: A, B_rad (Nemoh), B = B_rad + B_lin (total), F_exc, F_FK, F_D (e^{+iwt}). */
      coeffs(wq) {
        const v = ip.at(wq);
        const A = mat6(v.slice(0, 36)), Brad = mat6(v.slice(36, 72));
        const B = Brad.map((r, i) => r.map((b, j) => b + data.Bv[i][j]));
        const F = (o) => ({ re: v.slice(o, o + 6), im: v.slice(o + 6, o + 12) });
        return { w: wq, A, Brad, B, Fexc: F(72), Ffk: F(84), Fd: F(96), extrapolated: wq < wMin || wq > wMax };
      },

      /** Dynamic stiffness D(w) = -w^2 (M + A) + i w (B_rad + B_lin) + K, as {re, im} 6x6. */
      dynamicStiffness(wq, c) {
        c = c || model.coeffs(wq);
        const re = [], im = [];
        for (let i = 0; i < 6; i++) {
          re.push([]); im.push([]);
          for (let j = 0; j < 6; j++) {
            re[i].push(-wq * wq * (data.M[i][j] + c.A[i][j]) + data.K[i][j]);
            im[i].push(wq * c.B[i][j]);
          }
        }
        return { re, im };
      },

      /** RAO at frequency wq: coupled (E1) and 1-DOF (E2), complex per DOF (m/m, rad/m). */
      rao(wq) {
        const c = model.coeffs(wq), D = model.dynamicStiffness(wq, c);
        const X = solveComplex(D.re, D.im, c.Fexc.re, c.Fexc.im);
        const X1 = { re: [], im: [] };
        for (let j = 0; j < 6; j++) {
          const dr = D.re[j][j], di = D.im[j][j], dd = dr * dr + di * di;
          X1.re.push((c.Fexc.re[j] * dr + c.Fexc.im[j] * di) / dd);
          X1.im.push((c.Fexc.im[j] * dr - c.Fexc.re[j] * di) / dd);
        }
        return { w: wq, T: 2 * Math.PI / wq, coupled: X, single: X1, D, c, extrapolated: c.extrapolated };
      },

      /** RAO curves on a list of periods. */
      raoCurve(Ts) { return Ts.map((T) => model.rao(2 * Math.PI / T)); },

      /** Natural periods: (E4) with A(w_min), one fixed-point step, converged fixed point,
       *  coupled undamped eigen-periods, all in s. */
      naturalPeriods() { return naturalPeriods(model); },
    };
    return model;
  }

  // --------------------------------------------------------- natural periods
  function naturalPeriods(model) {
    const M = model.M, K = model.K;
    const Ajj = (j, wq) => model.coeffs(wq).A[j][j];
    const out = [];
    for (let j = 0; j < 6; j++) {
      const A0 = model.data.A[0][7 * j];                 // A_jj at w_min (longest period)
      const T0 = 2 * Math.PI * Math.sqrt((M[j][j] + A0) / K[j][j]);
      const A1 = Ajj(j, 2 * Math.PI / T0);
      const T1 = 2 * Math.PI * Math.sqrt((M[j][j] + A1) / K[j][j]);
      let Tc = T1;
      for (let it = 0; it < 500; it++) {
        const Tn = 2 * Math.PI * Math.sqrt((M[j][j] + Ajj(j, 2 * Math.PI / Tc)) / K[j][j]);
        if (Math.abs(Tn - Tc) < 1e-13 * Tc) { Tc = Tn; break; }
        Tc = Tn;
      }
      out.push({ dof: j, Mjj: M[j][j], A0, Kjj: K[j][j], T0, A1, T1, Tconv: Tc,
                 extrapolated: 2 * Math.PI / Tc < model.wMin });
    }
    // coupled undamped eigen-periods: det[K - w^2 (M + A(w))] = 0, solved separately for the
    // in-plane (surge, heave, pitch) and out-of-plane (sway, roll, yaw) subsystems, which are
    // uncoupled for these hulls (symmetric about y = 0).
    for (const idx of [[0, 2, 4], [1, 3, 5]]) {
      for (const r of coupledRoots(model, idx)) {
        const o = out[r.dof];
        if (o.Tcoupled === undefined) { o.Tcoupled = r.T; o.coupledExtrapolated = r.extrapolated; o.mode = r.mode; }
      }
    }
    return out;
  }

  function subsystem(model, idx, wq) {
    const A = model.coeffs(wq).A;
    return idx.map((i) => idx.map((j) => model.K[i][j] - wq * wq * (model.M[i][j] + A[i][j])));
  }

  function coupledRoots(model, idx) {
    const f = (wq) => det(subsystem(model, idx, wq));
    const roots = [];
    const w0 = 0.01, w1 = model.wMax, N = 4000;
    let wa = w0, fa = f(wa);
    for (let s = 1; s <= N; s++) {
      const wb = w0 * Math.pow(w1 / w0, s / N), fb = f(wb);
      if (fa === 0 || fa * fb < 0) {
        let lo = wa, hi = wb, flo = fa;
        for (let it = 0; it < 200; it++) {
          const mid = 0.5 * (lo + hi), fm = f(mid);
          if (flo * fm <= 0) hi = mid; else { lo = mid; flo = fm; }
          if (hi - lo < 1e-15 * hi) break;
        }
        const wr = 0.5 * (lo + hi);
        // mode shape: null vector of the 3x3 matrix (cross product of the two best rows)
        const Q = subsystem(model, idx, wr);
        const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        let v = [0, 0, 0], best = -1;
        for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
          const c = cr(Q[p], Q[q]), m = Math.hypot(...c);
          if (m > best) { best = m; v = c; }
        }
        const e = v.map((vi, k) => Math.abs(vi) * Math.sqrt(model.M[idx[k]][idx[k]]));
        const kmax = e.indexOf(Math.max(...e));
        const nrm = Math.max(...v.map(Math.abs)) || 1;
        roots.push({ w: wr, T: 2 * Math.PI / wr, dof: idx[kmax], extrapolated: wr < model.wMin,
                     mode: idx.map((d, k) => ({ dof: d, amp: v[k] / nrm })) });
      }
      wa = wb; fa = fb;
    }
    return roots;
  }

  // ------------------------------------------------------------- irregular sea
  /** JONSWAP spectrum (IEC TS 62600-2 Annex C, as in JSpectrum.m but element-wise),
   *  S(w) in m^2 s/rad. gamma from Tp/sqrt(Hs) as in JSpectrum.m. */
  function jonswap(Hs, Tp, w) {
    const fp = 1 / Tp, r = Tp / Math.sqrt(Hs);
    const gam = r <= 3.6 ? 5 : r > 5 ? 1 : Math.exp(5.75 - 1.15 * r);
    const C = 1 - 0.287 * Math.log(gam);
    const S = (wq) => {
      const f = wq / (2 * Math.PI);
      if (f <= 0) return 0;
      const sig = f <= fp ? 0.07 : 0.09;
      const Spm = 5 / 16 * Hs * Hs * Math.pow(fp, 4) * Math.pow(f, -5) * Math.exp(-5 / 4 * Math.pow(fp / f, 4));
      return C * Spm * Math.pow(gam, Math.exp(-((f - fp) * (f - fp)) / (2 * sig * sig * fp * fp))) / (2 * Math.PI);
    };
    return { gamma: gam, S: Array.isArray(w) ? w.map(S) : S(w) };
  }

  /** Trapezoidal integral of y(x). */
  function trapz(x, y) { let s = 0; for (let i = 1; i < x.length; i++) s += 0.5 * (y[i] + y[i - 1]) * (x[i] - x[i - 1]); return s; }

  // ---------------------------------------------------------------- pressure
  function decodeFloat32(b64) {
    const bin = atob(b64), n = bin.length, u8 = new Uint8Array(n);
    for (let i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    return new Float32Array(u8.buffer);
  }

  /** Decode the pressure data of one platform (window.WOEP_PRESSURE.x). */
  function createPressure(P) {
    const np = P.np, Nw = P.w.length;
    const verts = decodeFloat32(P.verts), pD = decodeFloat32(P.pD), pR = decodeFloat32(P.pR);
    const cen = new Float64Array(3 * np), nrm = new Float64Array(3 * np);
    for (let p = 0; p < np; p++) {
      const v = (k, c) => verts[9 * p + 3 * k + c];
      for (let c = 0; c < 3; c++) cen[3 * p + c] = (v(0, c) + v(1, c) + v(2, c)) / 3;
      const ux = v(1, 0) - v(0, 0), uy = v(1, 1) - v(0, 1), uz = v(1, 2) - v(0, 2);
      const wx = v(2, 0) - v(0, 0), wy = v(2, 1) - v(0, 1), wz = v(2, 2) - v(0, 2);
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const m = Math.hypot(nx, ny, nz) || 1;
      nrm[3 * p] = nx / m; nrm[3 * p + 1] = ny / m; nrm[3 * p + 2] = nz / m;   // points into the fluid
    }
    return {
      np, Nw, w: P.w, verts, cen, nrm,
      /** index of the stored frequency closest to wq */
      nearest(wq) { let b = 0; for (let i = 1; i < Nw; i++) if (Math.abs(P.w[i] - wq) < Math.abs(P.w[b] - wq)) b = i; return b; },
      /** complex pressure amplitudes (Pa) at stored frequency index iw for wave amplitude
       *  zetaA and body response Xi (complex RAO * zetaA, DOF 0..5), e^{+iwt}:
       *  incident (analytic, finite depth), diffraction, radiation (velocity = i w Xi). */
      amplitudes(iw, zetaA, Xi, h, g, rho) {
        const wq = P.w[iw], k = wavenumber(wq, h, g);
        const inc = new Float64Array(2 * np), dif = new Float64Array(2 * np), rad = new Float64Array(2 * np);
        // velocity phasors of surge, heave, pitch: V = i w Xi
        const dofs = [0, 2, 4];
        const Vr = dofs.map((d) => -wq * Xi.im[d]), Vi = dofs.map((d) => wq * Xi.re[d]);
        const coshkh = Math.cosh(k * h);
        for (let p = 0; p < np; p++) {
          const x = cen[3 * p], z = cen[3 * p + 2];
          const a = zetaA * rho * g * Math.cosh(k * (z + h)) / coshkh;
          inc[2 * p] = a * Math.cos(k * x); inc[2 * p + 1] = -a * Math.sin(k * x);   // e^{-ikx}
          const o = 2 * (iw * np + p);
          dif[2 * p] = zetaA * pD[o]; dif[2 * p + 1] = zetaA * pD[o + 1];
          let sr = 0, si = 0;
          for (let d = 0; d < 3; d++) {
            const q = 2 * ((iw * 3 + d) * np + p), pr = pR[q], pi = pR[q + 1];
            sr += pr * Vr[d] - pi * Vi[d]; si += pr * Vi[d] + pi * Vr[d];
          }
          rad[2 * p] = sr; rad[2 * p + 1] = si;
        }
        return { w: wq, k, inc, dif, rad };
      },
    };
  }

  root.WOEP_HYDRO = { DOF, wavenumber, waveInfo, makimaSlopes, makeInterpolant, solveComplex, det,
                      createModel, naturalPeriods, jonswap, trapz, createPressure };
})(typeof window !== "undefined" ? window : globalThis);
