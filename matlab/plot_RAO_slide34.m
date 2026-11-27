%% RAO FIGURES FOR THE SLIDES (slide 34, and optionally slides 36-37)
% Same layout and style as the original figure of slide 34 (three stacked panels,
% line with circle markers at the computed periods), but with the CORRECTED RAO:
%   * RAO per unit wave AMPLITUDE, RAO = Xi / zeta_a  (heave -> 1 m/m at long periods);
%   * e^{+iwt} convention (Nemoh data conjugated in woep_load);
%   * damping = radiation damping + linear damping of the data files (hydro.lindrag);
%   * coupled 6-DOF solution (E1), head waves (beta = 0).
% It uses the corrected helper functions of this folder (woep_load.m, RAO_calc.m), so the
% numbers are the same as in the web tool (Floating Wind Hydrodynamics Lab, RAO tab).
%
% Run it from the folder woep_hydrodynamics/matlab. Semisub.mat, Spar.mat and Barge.mat
% are found in matlab/data/ or in ../../Exercise_OffshoreStructures (see woep_load.m).
%
% Expected values for the semisub (coupled, at the computed periods), useful to check the
% run and to move the annotations of slide 34:
%   heave: max 1.57 m/m at T = 15.7 s;  -> 0.98 m/m at T = 30 s (the "1" mark, was "1/2")
%   pitch: max 3.79 deg/m at T = 27.2 s (3.87 deg/m at 27.0 s on a fine grid)
%   surge: 1.55 m/m at T = 30 s; the dip at the pitch resonance is now barely visible,
%          because the linear damping limits the pitch peak.

clear; close all

%% ---- settings
platform = "Semisub";           % "Semisub", "Spar" or "Barge"
savePNG  = true;                % export the figures as PNG for PowerPoint
dpi      = 300;
makePitchMotionFigure = true;   % slides 36-37 style: pitch motion amplitude for a wave height H
H        = 2;                   % m, wave height for the pitch motion figure (zeta_a = H/2)

%% ---- data and RAO
P = woep_load(platform);
hydro = P.hydro;
RAOn = RAO_calc(P.M, P.K, hydro, P.Bv, hydro.T);      % at the 50 computed periods (as the original)

dofs  = [1 3 5];
names = ["Surge RAO", "Heave RAO", "Pitch RAO"];
units = ["m/m", "m/m", "deg/m"];
sc    = [1 1 180/pi];                                  % pitch in deg/m

%% ---- figure of slide 34: three stacked panels, '-o', period on the x axis
f1 = figure('Color', 'w');
tiledlayout(3, 1)
for q = 1:3
    j = dofs(q);
    nexttile
    plot(RAOn.T, sc(q)*abs(RAOn.eta(j, :)), '-o')
    title(names(q))
    xlabel("period (s)")
    ylabel(units(q))
    xlim([0 30])
    grid on
end

% values to place the annotations of the slide (resonance lines, long-period limit)
fprintf('%s, RAO per unit wave amplitude (coupled, computed periods):\n', P.name);
for q = 1:3
    j = dofs(q);
    [v, i] = max(sc(q)*abs(RAOn.eta(j, :)));
    [~, i30] = max(RAOn.T);
    fprintf('  %-9s max %.3f %s at T = %.2f s; at T = %.1f s: %.3f %s\n', names(q), v, units(q), ...
        RAOn.T(i), RAOn.T(i30), sc(q)*abs(RAOn.eta(j, i30)), units(q));
end

if savePNG
    exportgraphics(f1, "RAO_" + lower(P.name) + "_slide34.png", 'Resolution', dpi);
end

%% ---- optional: pitch motion amplitude for a wave height H (slides 36-37 style)
if makePitchMotionFigure
    Tfine = 3:0.05:30;
    RAOf = RAO_calc(P.M, P.K, hydro, P.Bv, Tfine);
    zeta_a = H/2;
    f2 = figure('Color', 'w');
    plot(RAOf.T, zeta_a*rad2deg(abs(RAOf.eta(5, :))))   % amplitude = zeta_a * |RAO|
    xlabel("Period (s)")
    ylabel("pitch motion (deg)")
    title(sprintf("H = %g m", H))
    xlim([0 30])
    grid on
    [v, i] = max(zeta_a*rad2deg(abs(RAOf.eta(5, :))));
    fprintf('  Pitch motion for H = %g m: max %.2f deg at T = %.2f s\n', H, v, RAOf.T(i));
    if savePNG
        exportgraphics(f2, "pitch_motion_" + lower(P.name) + sprintf("_H%gm.png", H), 'Resolution', dpi);
    end
end
