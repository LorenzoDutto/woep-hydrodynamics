%% Exercises on the dynamics of floating platforms (corrected version)
% Same conventions as the slides and the web tool (Floating Wind Hydrodynamics Lab):
%   zeta(t) = zeta_a cos(w t) = Re{zeta_a e^{+iwt}} at O, head waves (beta = 0),
%   RAO = Xi / zeta_a (per unit wave AMPLITUDE), zeta_a = H/2,
%   damping = radiation damping B(w) (Nemoh) + constant linear damping Blin (hydro.lindrag).
% The data are converted by woep_load (complex conjugation e^{-iwt} -> e^{+iwt}).
% Complete the lines marked "% Complete".

%% Exercise 1: RAO of pitch motion (1-DOF, E2)
% Semisub data (Draft = 18 m, D_EC = 13 m, s_EC = 50 m)
P = woep_load("Semisub");
hydro = P.hydro;
M = P.M(5,5);       % kg*m^2  pitch inertia about O (includes m*z_G^2)
K = P.K(5,5);       % N*m/rad pitch restoring stiffness K55 = Khs,55 + Kg,55 + Km,55

% computed data from hydrodynamic analysis (Nemoh software)
w = hydro.w';                              % rad/s, ascending (w(1): T = 30 s)
T = 2*pi./w;                               % s
A = squeeze(hydro.A(5,5,:));               % kg*m^2      added mass (inertia) A55(w)
B = squeeze(hydro.B(5,5,:));               % N*m*s/rad   radiation damping B55(w)
Blin = P.Bv(5,5);                          % N*m*s/rad   linear damping B_lin,55 (hydro.lindrag), constant
Fexc = squeeze(hydro.Fexc(5,1,:));         % N*m/m       pitch excitation per 1 m of wave AMPLITUDE (beta = 0)
H = 2;                                     % m wave height
zeta_a = H/2;                              % m wave amplitude

figure();
tiledlayout(4,1)
nexttile
plot(T, A, '-o');
grid on
title("Added mass A_{55}")
xlabel("Period (s)")
ylabel("$kg\cdot m^2$", Interpreter="latex")

nexttile
plot(T, B, '-o');
grid on
title("Radiation damping B_{55} (the linear damping B_{lin,55} is added in D_{55})")
xlabel("Period (s)")
ylabel("$\frac{N m s}{rad}$", Interpreter="latex")

nexttile
plot(T, abs(Fexc), '-o');
grid on
title("|F_{exc,5}| per unit wave amplitude")
xlabel("Period (s)")
ylabel("$N m/m$", Interpreter="latex")

nexttile
plot(T, rad2deg(angle(Fexc)), '-o');
grid on
title("phase of F_{exc,5} relative to \zeta(t) at O")
xlabel("Period (s)")
ylabel("$deg$", Interpreter="latex")

%% write the equation of motion in frequency domain (E2): RAO5 = Fexc5 / D55
RAO5 = Fexc./(-w.^2.*(A+M) + 1i.*w.*(B+Blin) + K);  % Complete - See slides to check your results (rad/m)
x5 = zeta_a*RAO5;                            % Complete - complex pitch amplitude (rad) for H = 2 m
figure()
tiledlayout(2,1);
nexttile
plot(T, rad2deg(abs(RAO5)), '-o');
xlabel("Period (s)")
ylabel("|RAO_5| (deg/m)")
grid on
nexttile
plot(T, rad2deg(angle(RAO5)), '-o');
xlabel("Period (s)")
ylabel("\phi_5 (deg)")
grid on

% compare with the coupled 6x6 solution (E1)
R = RAO_calc(P.M, P.K, hydro, P.Bv, T);
nexttile(1); hold on; plot(T, rad2deg(abs(R.eta(5,:))), '-'); legend("1-DOF (E2)", "coupled (E1)");
nexttile(2); hold on; plot(T, rad2deg(angle(R.eta(5,:))), '-');

%% Exercise 2: compute natural period (E4)
Tn = 2*pi*sqrt((A(1)+M)/K) % Complete - A(1) = A55 at the longest period (30 s), approximation of A55(0)
% one fixed-point iteration with the added mass at the natural frequency
A_n = interp1(w, A, 2*pi/Tn, "makima", A(1));  % held at A(1) if 2*pi/Tn < w(1)
Tn1 = 2*pi*sqrt((A_n+M)/K) % Complete

%% Exercise 3: from frequency to time domain (E3)
t = linspace(0, 100, 1000); % s timesteps

nw = 1;                     % index of frequency (w(1): T = 30 s)
w_wave = w(nw);             % rad/s wave frequency
T_wave = 2*pi/w_wave;       % s wave period
H3 = 1;                     % m wave height of this exercise
zeta_a3 = H3/2;

R3 = RAO_calc(P.M, P.K, hydro, P.Bv, T_wave);   % coupled solution (E1), as in the web tool
x = rad2deg(zeta_a3*R3.eta(5));                 % complex number that represents the pitch motion, in degrees

% time domain signal from the complex number: xi(t) = Re{x e^{i w t}}
pitch = real(x)*cos(w_wave*t) - imag(x)*sin(w_wave*t);
% Or in an equivalent form:
pitch = abs(x)*cos(w_wave*t + angle(x));        % Complete

WAVE = (1+0i)*zeta_a3;                          % m complex number that represents the wave elevation at O
wave_elev = abs(WAVE)*cos(w_wave*t + angle(WAVE));

figure();
yyaxis left
plot(t, pitch);
ylabel("pitch (deg)")
yyaxis right
plot(t, wave_elev);
ylabel("wave elevation at O (m)")
xlabel("time (s)")
title(sprintf("Wave period: %.1f s, H = %.1f m: pitch amplitude %.3f deg, phase %+.1f deg", T_wave, H3, abs(x), rad2deg(angle(x))));
