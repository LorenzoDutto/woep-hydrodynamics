# Floating Wind Hydrodynamics Lab

**Version 1.0.0.** An interactive tool for the course **Wind and Ocean Energy Plants**. It belongs to the exercise on the hydrodynamics of floating offshore wind turbines and follows the hydrostatics exercise ([Floating Wind Hydrostatics Lab](https://github.com/LorenzoDutto/woep-hydrostatics)).

Open the lab online: <https://lorenzodutto.github.io/woep-hydrodynamics/> (served from the `docs/` folder).

The same 15 MW turbine floats on three platforms: a **semisubmersible**, a **spar** and a **barge**. In regular head waves the tool shows:

* the hydrodynamic coefficients A(ω), B(ω) and F̂<sub>exc</sub>(ω);
* the response amplitude operators (RAO), coupled and 1-DOF;
* the natural periods;
* the motions in the time domain, with the pressure on the hull (incident, diffraction, radiation, hydrostatic).

Four guided exercises check your answers.

The tool runs entirely in your web browser. **You don't need an internet connection, MATLAB, Python or any installation.**

---

## 1. How to use it

**Online.** Open the GitHub Pages address of this repository.

**Offline.**

1. Download the repository: green **Code** button, then **Download ZIP**, and unzip it.
2. Open the folder `docs`.
3. **Double-click `index.html`.** It opens in your browser (any recent Chrome, Firefox, Edge or Safari).

Keep the folder `docs` complete: `index.html` needs `css/`, `js/` and `data/`.

You can open a tab directly by adding its name to the address: `index.html#rao`, `#tn`, `#time`, `#cmp`, `#coef`, `#conv`.

---

## 2. What you learn (learning objectives)

| | After the exercise you can … | Where |
|---|---|---|
| LO1 | name the linear wave–body loads (hydrostatic; excitation = Froude–Krylov + diffraction; radiation = added mass + damping) and say which depend on the frequency | Conventions, Coefficients, Exercise 0, Time domain |
| LO2 | read A(ω), B(ω) and \|F̂<sub>exc</sub>(ω)\| with their units and explain their trends | Coefficients, Exercise 0 |
| LO3 | compute an RAO by hand with the 1-DOF equation (E2) and compare it with the coupled solution (E1) | RAO, Exercise 1 |
| LO4 | compute a natural period with (E4), judge whether it lies in the wave band, relate the resonant peak to the damping (E5) | Natural periods, Exercise 2 |
| LO5 | reconstruct ξ<sub>j</sub>(t) from a complex amplitude (E3) and read amplitude and phase | Time domain, Exercise 3 |
| LO6 | compare the three platforms in the same sea state | Compare platforms, Exercise 4 |

---

## 3. Conventions (as in the slides)

* **Frame.** Origin O at the still water level, on the axis of the undisplaced platform. x points downwind, z up. M, A, B, K and F̂<sub>exc</sub> refer to O.
* **Degrees of freedom.** ξ<sub>1</sub> … ξ<sub>6</sub> are surge, sway, heave, roll, pitch and yaw. Positive pitch tilts the tower top downwind.
* **Waves.** Head waves only: the wave travels along +x (heading β = 0), perpendicular to the rotor plane.
  * At O: ζ(t) = ζ<sub>a</sub> cos ωt = Re{ζ<sub>a</sub> e<sup>iωt</sup>}, with H = 2ζ<sub>a</sub>.
  * Phases are measured from ζ(t) at O.
* **Equations.**
  * (E1) D(ω) Ξ̂ = ζ<sub>a</sub> F̂<sub>exc</sub>, with D(ω) = −ω²[M + A(ω)] + iω[B(ω) + B<sub>lin</sub>] + K.
  * (E2) Ξ̂<sub>j</sub> = ζ<sub>a</sub> F̂<sub>exc,j</sub> / D<sub>jj</sub>(ω).
  * (E3) ξ<sub>j</sub>(t) = ζ<sub>a</sub>\|RAO<sub>j</sub>\| cos(ωt + φ<sub>j</sub>).
  * (E4) T<sub>j</sub> = 2π √[(M<sub>jj</sub> + A<sub>jj</sub>(ω<sub>j</sub>))/K<sub>jj</sub>].
  * (E5) \|RAO<sub>j</sub>(ω<sub>j</sub>)\| ≈ \|F̂<sub>exc,j</sub>\| / (ω<sub>j</sub>[B<sub>jj</sub> + B<sub>lin,jj</sub>]).
* **RAO.** RAO = Ξ̂/ζ<sub>a</sub>, **per unit wave amplitude**, in m/m and deg/m.
* **Damping.** Radiation damping B(ω) from the panel method plus the constant linear damping B<sub>lin</sub> of the data files (`lindrag`). Both are shown and both enter D(ω). Near the pitch and heave resonances B<sub>lin</sub> is larger than the radiation damping.

---

## 4. The data

The coefficients come from the panel code **Nemoh** (A. Babarit and G. Delhommeau (2015), *Theoretical and numerical aspects of the open source BEM solver NEMOH*, Proc. 11th EWTEC, Nantes). There are 50 periods from 3 to 30 s.

* **Interpolation.** Between the computed periods the tool uses modified Akima interpolation in ω, the same algorithm as MATLAB `makima`.
* **Beyond 30 s.** The coefficients are held at their T = 30 s value. The tool flags where this happens (surge, sway, yaw and the spar pitch).
* **Pressure.** It is stored only at the 50 computed periods, for the half hull y ≤ 0 (the hulls are symmetric).

The web data in `docs/data/` are exported from the MATLAB files of the course by `tools/export_data.m`. While preparing them, the original MATLAB material was checked (report: `tools/inspect_report.txt`). These points are corrected in the tool:

| Issue in the original scripts | In this tool |
|---|---|
| The Nemoh data use e<sup>−iωt</sup>, while the scripts solve with +iωB (e<sup>+iωt</sup>), so the phases are reversed and the coupled magnitudes change by a few per cent | Data conjugated to e<sup>+iωt</sup>. Checked by integrating the incident, diffraction and radiation pressures over the hull |
| `RAO_calc.m` multiplies by 0.5, which gives a response per unit wave **height** | RAO per unit wave **amplitude** everywhere |
| Two different viscous damping matrices (a factor of 1000 apart) | One: `lindrag` of the data files |
| Deep-water wavelength combined with the finite-depth decay | Finite-depth dispersion relation, solved numerically |
| The two time-domain formulas of `exercise_dynamics.m` are not equivalent (sign of the sin term) | Re{Ξ̂ e<sup>iωt</sup>} = Re Ξ̂ cos ωt − Im Ξ̂ sin ωt |
| `JSpectrum.m` divides with `/` instead of `./` | Not used by the tool (regular waves only); `hydro.js` keeps an element-wise JONSWAP (IEC TS 62600-2:2019, Annex C) for reference |
| `RAO_calc.m` silently alters a few excitation values (`filloutliers`) | Data used as computed |

**Known limitation.** Below about 5 s the barge coefficients are affected by the irregular frequencies of the panel method: its radiation damping becomes negative at T ≤ 4.65 s. This range is shaded in the plots.

---

## 5. Files

| Path | Content |
|---|---|
| `docs/index.html` | page layout (open this one) |
| `docs/css/style.css` | appearance, light and dark mode (same design as the Hydrostatics Lab) |
| `docs/js/hydro.js` | **numerics only**, commented: interpolation, complex 6×6 solver (Gaussian elimination with partial pivoting), dispersion relation, natural periods, JONSWAP, pressure |
| `docs/js/plots.js` | SVG line plots (no external libraries) |
| `docs/js/app.js` | interface, figures, animations, exercises |
| `docs/data/*.js` | data of the three platforms; `pressure_*.js` are loaded only when needed |
| `docs/img/` | MOREnergy Lab logo: `logo-more.png` (web, 640 px) and `logo-more-full.png` (original) |
| `matlab/` | corrected MATLAB scripts of the exercise (see below) |
| `tools/` | MATLAB tools for the instructor (see below) |

### MATLAB scripts (offline path)

`matlab/` contains corrected copies of the scripts used in class. They use the same conventions, normalisation and damping as the web tool, and give the same numbers.

| File | Content |
|---|---|
| `exercise_dynamics.m` | Exercises 1–3 (pitch RAO, natural period, time domain); complete the lines marked `% Complete` |
| `Frequency_Domain_Analysis.m` | coupled and 1-DOF RAO of surge, heave and pitch |
| `plot_HydrodynamicProperties.m` | A, B and \|F̂<sub>exc</sub>\| against the period |
| `plot_RAO_pressure.m` | animation of the pressure on the hull |
| `woep_load.m` | loads a platform and converts the data (the only place where this is done; the `.mat` files are not modified) |
| `RAO_calc.m`, `PlotPressure.m` | helper functions |

The `.mat` files (`Semisub.mat`, `Spar.mat`, `Barge.mat`) are not distributed with this repository. Put them in `matlab/data/` and run the scripts from the `matlab` folder. `tools/test_matlab.m` runs the four scripts and checks them against the web solver.

### For instructors

The tools in `tools/` need the `.mat` files of the course, which are not in this repository. By default they look in `../Exercise_OffshoreStructures`, or you can pass the folder as an argument.

```
matlab -batch "addpath tools; inspect_data"      % data checks -> tools/inspect_report.txt
matlab -batch "addpath tools; export_data"       % writes docs/data/*.js
matlab -batch "addpath tools; test_solver"       % reference results -> tools/ref_solver.js
matlab -batch "addpath tools; test_matlab"       % checks of the corrected scripts in matlab/
```

Then open `tools/test_solver.html` in a browser. It compares `hydro.js` with the MATLAB reference (tolerance 10⁻⁶) and lists the physical sanity checks. `tools/serve.ps1` is a small local web server for development; students do not need it.

* **Exercises.** They are defined in `docs/js/app.js` (`buildEx0` … `buildEx4`). The expected answers are always computed by the solver at runtime. Exercise 0 (Hydrodynamic coefficients tab, about 6 min, after slides 24–25) reads A₃₃, B₃₃ and |F̂<sub>exc,3</sub>| in heave; `tools/test_ex0.html` checks its expected answers.
* **Instructor mode.** Open `docs/index.html?instructor` (or `#instructor`). Every exercise then has a **Show solution** button: it fills in the expected answers, marks the questions as solved (also the follow-up ones) and shows the solution in a large font for the projector (Exercise 0: one line per question with the card or plot to read and the value). Without the flag the button is not there.
* **Wave band.** The default is 5–20 s; it is editable in the page.

---

## 6. Licence and credits

* Code: MIT licence. Teaching content (texts, exercises, figures): CC BY 4.0. See [LICENSE](LICENSE).
* Developed by MOREnergy Lab (Marine Offshore Renewable Energy Lab), Politecnico di Torino, for the course Wind and Ocean Energy Plants.
