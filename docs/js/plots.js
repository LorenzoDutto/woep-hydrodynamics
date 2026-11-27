/* ==========================================================================
 *  plots.js  -  small SVG line-plot helper (no external libraries)
 * ==========================================================================
 *  linePlot(svg, opts) draws axes, ticks, grid, series, vertical markers, shaded
 *  bands, a cursor and a hover readout into an <svg> element. The drawing is sized
 *  to the element (call it again after a resize).
 *
 *  opts = {
 *    xLabel, yLabel, yLabelRight,          axis labels (with units)
 *    xRange: [a, b], yRange: [a, b] | null (auto), yRangeRight,
 *    yTicks: [..] (optional fixed ticks), yZero: true (include 0 in auto range)
 *    series: [{ x, y, color, width, dash, label, points (bool), right (bool), opacity }],
 *    markers: [{ x, color, dash, label }]    vertical lines
 *    bands:   [{ x0, x1, fill, label }]       shaded x intervals
 *    cursor:  x                               vertical line at the current value
 *    fmtX, fmtY, fmtYR                        number formatters for the readout
 *    legend: true
 *  }
 * ========================================================================== */
(function (root) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";

  function niceStep(raw) {
    const p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
  }
  function ticks(a, b, n) {
    if (!(b > a)) { b = a + 1; }
    const st = niceStep((b - a) / n), out = [];
    for (let v = Math.ceil(a / st - 1e-9) * st; v <= b + st * 1e-9; v += st) out.push(Math.abs(v) < st * 1e-9 ? 0 : v);
    return out;
  }
  /** Compact number format: 1.2e7 style for large/small values, otherwise up to 3 decimals. */
  function fmt(v, sig = 3) {
    if (v === null || v === undefined || !isFinite(v)) return "–";
    const a = Math.abs(v);
    if (a === 0) return "0";
    if (a >= 1e5 || a < 1e-3) {
      const e = Math.floor(Math.log10(a)), m = v / Math.pow(10, e);
      return `${m.toFixed(Math.max(0, sig - 1))}e${e}`.replace("-", "−");
    }
    const dec = Math.max(0, sig - 1 - Math.floor(Math.log10(a)));
    return v.toFixed(Math.min(dec, 4)).replace("-", "−");
  }
  function autoRange(series, right, zero) {
    let lo = Infinity, hi = -Infinity;
    for (const s of series) {
      if (!!s.right !== right) continue;
      for (const y of s.y) if (isFinite(y)) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    }
    if (!isFinite(lo)) return [0, 1];
    if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (hi === lo) { hi = lo + (Math.abs(lo) || 1); }
    const pad = 0.06 * (hi - lo);
    return [lo === 0 ? 0 : lo - pad, hi + pad];
  }
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

  function linePlot(svg, o) {
    const W = Math.max(svg.clientWidth || 600, 200), H = Math.max(svg.clientHeight || 300, 140);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const fs = 11.5;
    const hasRight = o.series.some((s) => s.right);
    const ml = 62, mr = hasRight ? 62 : 14, mt = o.legend === false ? 10 : 26, mb = 38;
    const [x0, x1] = o.xRange;
    const [y0, y1] = o.yRange || autoRange(o.series, false, o.yZero !== false);
    const [r0, r1] = hasRight ? (o.yRangeRight || autoRange(o.series, true, true)) : [0, 1];
    const X = (x) => ml + (x - x0) / (x1 - x0) * (W - ml - mr);
    const Y = (y) => mt + (y1 - y) / (y1 - y0) * (H - mt - mb);
    const YR = (y) => mt + (r1 - y) / (r1 - r0) * (H - mt - mb);
    const clipId = "c" + Math.random().toString(36).slice(2);
    let s = `<defs><clipPath id="${clipId}"><rect x="${ml}" y="${mt}" width="${W - ml - mr}" height="${H - mt - mb}"/></clipPath></defs>`;
    // bands
    for (const b of o.bands || []) {
      const a = Math.max(Math.min(b.x0, b.x1), x0), c = Math.min(Math.max(b.x0, b.x1), x1);
      if (c > a) {
        s += `<rect x="${X(a)}" y="${mt}" width="${X(c) - X(a)}" height="${H - mt - mb}" fill="${b.fill}"/>`;
        if (b.label) s += `<text x="${(X(a) + X(c)) / 2}" y="${mt + 11}" font-size="${fs - 1.5}" text-anchor="middle" fill="var(--muted)">${esc(b.label)}</text>`;
      }
    }
    // grid and ticks
    const xt = o.xTicks || ticks(x0, x1, Math.max(3, Math.floor((W - ml - mr) / 70)));
    const yt = o.yTicks || ticks(y0, y1, Math.max(3, Math.floor((H - mt - mb) / 40)));
    for (const t of xt) if (t >= x0 - 1e-9 && t <= x1 + 1e-9) {
      s += `<line x1="${X(t)}" x2="${X(t)}" y1="${mt}" y2="${H - mb}" stroke="var(--line)" stroke-width="0.7"/>`;
      s += `<text x="${X(t)}" y="${H - mb + 14}" font-size="${fs}" text-anchor="middle">${fmt(t)}</text>`;
    }
    for (const t of yt) if (t >= y0 - 1e-9 * Math.abs(y1 - y0) && t <= y1 + 1e-9 * Math.abs(y1 - y0)) {
      s += `<line x1="${ml}" x2="${W - mr}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)" stroke-width="${t === 0 ? 1.3 : 0.7}"/>`;
      s += `<text x="${ml - 5}" y="${Y(t) + 4}" font-size="${fs}" text-anchor="end">${fmt(t)}</text>`;
    }
    if (hasRight) for (const t of ticks(r0, r1, Math.max(3, Math.floor((H - mt - mb) / 40)))) {
      if (t < r0 || t > r1) continue;
      s += `<text x="${W - mr + 5}" y="${YR(t) + 4}" font-size="${fs}">${fmt(t)}</text>`;
    }
    s += `<rect x="${ml}" y="${mt}" width="${W - ml - mr}" height="${H - mt - mb}" fill="none" stroke="var(--muted)" stroke-width="0.8"/>`;
    s += `<text x="${(ml + W - mr) / 2}" y="${H - 6}" font-size="${fs + 0.5}" text-anchor="middle">${o.xLabel || ""}</text>`;
    s += `<text transform="translate(13 ${(mt + H - mb) / 2}) rotate(-90)" font-size="${fs + 0.5}" text-anchor="middle">${o.yLabel || ""}</text>`;
    if (hasRight) s += `<text transform="translate(${W - 10} ${(mt + H - mb) / 2}) rotate(90)" font-size="${fs + 0.5}" text-anchor="middle">${o.yLabelRight || ""}</text>`;
    // markers
    let mk = "";
    (o.markers || []).forEach((m, i) => {
      if (!(m.x >= x0 && m.x <= x1)) return;
      mk += `<line x1="${X(m.x)}" x2="${X(m.x)}" y1="${mt}" y2="${H - mb}" stroke="${m.color || "var(--muted)"}" stroke-width="1.3" stroke-dasharray="${m.dash || "5 4"}"/>`;
      if (m.label) {
        const right = X(m.x) < W - mr - 80;
        mk += `<text x="${X(m.x) + (right ? 4 : -4)}" y="${mt + 24 + 13 * (i % 3)}" font-size="${fs - 1}" fill="${m.color || "var(--muted)"}" text-anchor="${right ? "start" : "end"}">${m.label}</text>`;
      }
    });
    s += mk;
    // series
    let g = `<g clip-path="url(#${clipId})">`;
    for (const se of o.series) {
      const Yf = se.right ? YR : Y;
      let d = "", pen = false;
      for (let i = 0; i < se.x.length; i++) {
        const xv = se.x[i], yv = se.y[i];
        if (!isFinite(xv) || !isFinite(yv)) { pen = false; continue; }
        if (se.wrap && pen && Math.abs(yv - se.y[i - 1]) > 180) pen = false;   // phase jump at +-180 deg: do not join
        d += (pen ? "L" : "M") + X(xv).toFixed(1) + " " + Yf(yv).toFixed(1);
        pen = true;
      }
      if (!se.points || se.line) g += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="${se.width || 2}" stroke-dasharray="${se.dash || ""}" opacity="${se.opacity || 1}" stroke-linejoin="round"/>`;
      if (se.points) for (let i = 0; i < se.x.length; i++) {
        if (se.x[i] < x0 || se.x[i] > x1 || !isFinite(se.y[i])) continue;
        g += `<circle cx="${X(se.x[i]).toFixed(1)}" cy="${Yf(se.y[i]).toFixed(1)}" r="${se.r || 3}" fill="${se.fill || "var(--panel)"}" stroke="${se.color}" stroke-width="1.1"/>`;
      }
    }
    g += "</g>";
    s += g;
    if (o.cursor !== undefined && o.cursor >= x0 && o.cursor <= x1) {
      s += `<line x1="${X(o.cursor)}" x2="${X(o.cursor)}" y1="${mt}" y2="${H - mb}" stroke="var(--ink)" stroke-width="1.4"/>`;
    }
    // legend
    if (o.legend !== false) {
      let lx = ml + 2;
      for (const se of o.series) {
        if (!se.label) continue;
        const w = 26 + 6.3 * se.label.replace(/<[^>]+>/g, "").length;
        if (lx + w > W - mr) break;
        s += se.points && !se.line
          ? `<circle cx="${lx + 9}" cy="${mt - 13}" r="2.6" fill="var(--panel)" stroke="${se.color}"/>`
          : `<line x1="${lx}" x2="${lx + 18}" y1="${mt - 13}" y2="${mt - 13}" stroke="${se.color}" stroke-width="${se.width || 2}" stroke-dasharray="${se.dash || ""}"/>`;
        s += `<text x="${lx + 22}" y="${mt - 9}" font-size="${fs - 0.5}">${se.label}</text>`;
        lx += w;
      }
    }
    s += `<g class="hover" pointer-events="none"></g><rect class="hit" x="${ml}" y="${mt}" width="${W - ml - mr}" height="${H - mt - mb}" fill="transparent"/>`;
    svg.innerHTML = s;
    // hover readout: nearest x of the first series with a label, values of every labelled series
    const hit = svg.querySelector(".hit"), hov = svg.querySelector(".hover");
    const main = o.series.find((se) => se.label && !se.points) || o.series[0];
    if (!main || o.hover === false) return { X, Y, YR };
    const fx = o.fmtX || ((v) => fmt(v)), fy = o.fmtY || ((v) => fmt(v)), fyr = o.fmtYR || fy;
    hit.addEventListener("mousemove", (ev) => {
      const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      const xv = x0 + (p.x - ml) / (W - ml - mr) * (x1 - x0);
      let lines = [`${o.xName || "x"} = ${fx(xv)}`], dots = "";
      for (const se of o.series) {
        if (!se.label || se.points) continue;
        let best = -1, bd = Infinity;
        for (let i = 0; i < se.x.length; i++) { const dd = Math.abs(se.x[i] - xv); if (dd < bd) { bd = dd; best = i; } }
        if (best < 0 || !isFinite(se.y[best])) continue;
        const Yf = se.right ? YR : Y;
        dots += `<circle cx="${X(se.x[best])}" cy="${Yf(se.y[best])}" r="3.5" fill="${se.color}"/>`;
        lines.push(`${se.label.replace(/<[^>]+>/g, "")}: ${(se.right ? fyr : fy)(se.y[best])}`);
      }
      const bw = 12 + 6.4 * Math.max(...lines.map((l) => l.length)), bh = 6 + 14 * lines.length;
      const bx = p.x + bw + 14 > W - mr ? p.x - bw - 10 : p.x + 10, by = mt + 4;
      hov.innerHTML = `<line x1="${p.x}" x2="${p.x}" y1="${mt}" y2="${H - mb}" stroke="var(--muted)" stroke-dasharray="2 3"/>${dots}` +
        `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="5" fill="var(--panel)" stroke="var(--line)" opacity="0.95"/>` +
        lines.map((l, i) => `<text x="${bx + 6}" y="${by + 15 + 14 * i}" font-size="${fs}">${esc(l)}</text>`).join("");
    });
    hit.addEventListener("mouseleave", () => { hov.innerHTML = ""; });
    return { X, Y, YR };
  }

  root.WOEP_PLOTS = { linePlot, fmt, ticks, niceStep };
})(window);
