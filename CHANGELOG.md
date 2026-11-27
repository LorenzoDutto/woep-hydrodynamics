# Changelog

All notable changes to the Floating Wind Hydrodynamics Lab are listed here.
The project uses [semantic versioning](https://semver.org/): MAJOR.MINOR.PATCH.

## 1.0.1
### Removed
- `matlab/` folder (offline scripts) and `tools/test_matlab.*`. The web tool in `docs/` is unchanged and needs no MATLAB.

## [1.0.0] - 2026-11-27

First public release.

### Added

**Tabs**

- Conventions, Hydrodynamic coefficients, RAO, Natural periods, Time domain (with the pressure on the hull, by component), Compare platforms.

**Exercises**

- Five guided exercises (Ex 0 to Ex 4; Ex 1 to Ex 4 listed here, Ex 0 below) with answer checking (±2 %, ±2° for phases), hints, and explanations.
- The explanation appears after a correct answer or after three attempts.

**Data and conventions**

- Head waves only (β = 0).
- Time convention e^{+iωt}.
- RAO per unit wave amplitude.
- Damping = radiation B(ω) + linear B_lin (`lindrag`), both shown explicitly.

**Tools and verification**

- MATLAB tools for data inspection and export.
- A browser test comparing the JavaScript solver with a MATLAB reference.

**Exercise 0 and instructor mode**

- Added Exercise 0 (reading the hydrodynamic coefficients): heave, T = 10 s, at the bottom of the Hydrodynamic coefficients tab (badge "Ex 0"); objective D-LO1, D-LO2, slides 24–25, equation D3. Five questions (A₃₃/M₃₃ of the semisub and of the barge, smallest added mass ratio, B₃₃ at 30 s against 10 s, period of the minimum of |F̂<sub>exc,3</sub>|) and a follow-up question on the small heave RAO peak at resonance. All answers computed from the data at runtime.
- Instructor mode for all exercises: `index.html?instructor` (or `#instructor`) adds a Show solution button that fills in the answers and shows the solution.
- `tools/test_ex0.html`: check of the expected answers of Exercise 0 (browser page, as `tools/test_solver.html`).
- Exercises can show an objective line.
- The "Heave excitation" note of the Coefficients tab gives the period of the semisub minimum between 10 and 20 s only after Exercise 0 is answered (it is the answer of question 5).
- Multiple-choice questions with long options are shown as radio buttons (only the follow-up question of Exercise 0 has such options).
