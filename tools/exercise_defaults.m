function exercise_defaults(dataDir)
% EXERCISE_DEFAULTS  Default numbers and expected answers of Exercises 1-4 (Checkpoint 2),
% and the size budget of the pressure data. Independent of the web tool; the tool will
% recompute the same answers at runtime (cross-checked in test_solver).
%
% Usage, from the repository root:  matlab -batch "addpath tools; exercise_defaults"
% Conventions: e^{+iwt} (Nemoh data conjugated), RAO = Xi/zeta_a, makima in w,
% Bv = hydro.lindrag, beta = 0.

root = fileparts(fileparts(mfilename('fullpath')));
if nargin < 1, dataDir = fullfile(root, '..', 'Exercise_OffshoreStructures'); end
rep = fullfile(root, 'tools', 'exercise_defaults.txt');
if exist(rep, 'file'), delete(rep); end
diary(rep); cleanup = onCleanup(@() diary('off'));
names = {'Semisub', 'Spar', 'Barge'};
for n = 1:3, S = load(fullfile(dataDir, [names{n} '.mat'])); P{n} = prep(S.OUT); end %#ok<AGROW>

%% Exercise 1
fprintf('EXERCISE 1: pitch RAO of the semisub, beta = 0, 1-DOF (E2), then coupled (E1)\n');
p = P{1};
for T = [10 20 27]
    c = at(p, T);
    j = 5; D55 = -c.w^2*(p.M(j,j) + c.A(j,j)) + 1i*c.w*(c.B(j,j) + p.Bv(j,j)) + p.K(j,j);
    R1 = c.F(j)/D55; Rc = c.X(j);
    fprintf('\nT = %g s, w = %.5f rad/s\n', T, c.w);
    fprintf('  M_55 = %.4e kg m2, A_55 = %.4e kg m2, B_55 = %.4e N m s/rad, B_v,55 = %.3e N m s/rad, K_55 = %.4e N m/rad\n', ...
        p.M(5,5), c.A(5,5), c.B(5,5), p.Bv(5,5), p.K(5,5));
    fprintf('  F_exc,5 = %.4e %+.4ei N m/m  (|F| = %.4e, phase %+.2f deg)\n', real(c.F(5)), imag(c.F(5)), abs(c.F(5)), rad2deg(angle(c.F(5))));
    fprintf('  D_55 = %.4e %+.4ei N m/rad\n', real(D55), imag(D55));
    fprintf('  1-DOF: |RAO_5| = %.4f deg/m, phi_5 = %+.2f deg; H = 2 m -> amplitude %.4f deg\n', rad2deg(abs(R1)), rad2deg(angle(R1)), 1*rad2deg(abs(R1)));
    fprintf('  coupled: |RAO_5| = %.4f deg/m, phi_5 = %+.2f deg; H = 2 m -> amplitude %.4f deg (ratio coupled/1-DOF %.3f)\n', ...
        rad2deg(abs(Rc)), rad2deg(angle(Rc)), rad2deg(abs(Rc)), abs(Rc)/abs(R1));
    fprintf('  coupling terms: M_15 = %.3e, A_15 = %.3e, B_15 = %.3e, D_15 = %.3e %+.3ei, D_35 = %.3e %+.3ei\n', p.M(1,5), c.A(1,5), c.B(1,5), ...
        real(c.D(1,5)), imag(c.D(1,5)), real(c.D(3,5)), imag(c.D(3,5)));
end

%% Exercise 2
fprintf('\nEXERCISE 2: natural periods (E4), A(w_min) then one fixed-point step, band 5-20 s\n');
for q = [1 5; 1 3; 3 3; 3 5; 2 5; 2 3]'
    p = P{q(1)}; j = q(2);
    T0 = 2*pi*sqrt((p.M(j,j) + p.A(j,j,1))/p.K(j,j));
    A1 = iw(p.w, p.A(j,j,:), 2*pi/T0);
    T1 = 2*pi*sqrt((p.M(j,j) + A1)/p.K(j,j));
    Tc = T1; for it = 1:200, Tc = 2*pi*sqrt((p.M(j,j) + iw(p.w, p.A(j,j,:), 2*pi/Tc))/p.K(j,j)); end
    Tf = linspace(3, 30, 2701); a = arrayfun(@(t) abs(subsref(at(p, t), struct('type', {'.', '()'}, 'subs', {'X', {j}}))), Tf);
    ip = find(a(2:end-1) > a(1:end-2) & a(2:end-1) > a(3:end)) + 1; [~, qq] = max(a(ip)); pk = Tf(ip(qq));
    fprintf('%-8s DOF %d: M_jj = %.4e, A_jj(w_min) = %.4e, K_jj = %.4e -> T_j = %.2f s; A_jj(2pi/T_j) = %.4e -> T_j = %.2f s (converged %.2f s); inside 5-20 s band: %d; coupled RAO peak at %.2f s\n', ...
        names{q(1)}, j, p.M(j,j), p.A(j,j,1), p.K(j,j), T0, A1, T1, Tc, T1 >= 5 && T1 <= 20, pk);
end

%% Exercise 3
fprintf('\nEXERCISE 3: back to the time domain, semisub pitch, H = 1 m (zeta_a = 0.5 m), coupled RAO\n');
p = P{1};
for T = [30 10]
    c = at(p, T); X5 = 0.5*c.X(5);
    fprintf('T = %g s: Xi_5 = %.5f %+.5fi deg -> amplitude %.4f deg, phase %+.2f deg (%s); crest-to-crest time shift %.2f s\n', T, ...
        rad2deg(real(X5)), rad2deg(imag(X5)), rad2deg(abs(X5)), rad2deg(angle(X5)), ternary(angle(X5) > 0, 'leads', 'lags'), -angle(X5)/c.w);
end

%% Exercise 4
fprintf('\nEXERCISE 4: T = 10 s, H = 5 m (zeta_a = 2.5 m), beta = 0, coupled\n');
for n = 1:3
    p = P{n}; c = at(p, 10); k = wnum(c.w, p.h, p.gg);
    Tn = zeros(1, 6); for j = [1 3 5], Tn(j) = 2*pi*sqrt((p.M(j,j) + p.A(j,j,1))/p.K(j,j)); end
    fprintf('%-8s h = %3.0f m: lambda = %.1f m, kh = %.2f | surge %.3f m, heave %.3f m, pitch %.3f deg | T1 %.1f, T3 %.2f, T5 %.2f s\n', names{n}, p.h, 2*pi/k, k*p.h, ...
        2.5*abs(c.X(1)), 2.5*abs(c.X(3)), 2.5*rad2deg(abs(c.X(5))), Tn(1), Tn(3), Tn(5));
    fprintf('         K_55 = %.3e, M_55 + A_55(10 s) = %.3e, |F_exc,5(10 s)| = %.3e N m/m, |F5|/|D55| = %.3f deg/m\n', p.K(5,5), p.M(5,5) + c.A(5,5), abs(c.F(5)), ...
        rad2deg(abs(c.F(5)/c.D(5,5))));
    % pressure components on the hull at T = 10 s: RMS over panels of the amplitude
    [pi_, pd, pr] = pressures(p, 10, 2.5, c);
    fprintf('         RMS pressure amplitude on the hull (Pa): incident %.0f, diffraction %.0f, radiation %.0f; total %.0f\n', ...
        sqrt(mean(abs(pi_).^2)), sqrt(mean(abs(pd).^2)), sqrt(mean(abs(pr).^2)), sqrt(mean(abs(pi_ + pd + pr).^2)));
end

%% Pressure data budget
fprintf('\nPRESSURE DATA BUDGET (float32, base64 = x 4/3; geometry = 3 vertices x 3 coords per panel)\n');
for n = 1:3
    p = P{n}; np = p.g.np; nh = sum(p.g.cen(:,2) <= 1e-6);
    b = @(npan, ncomp, nf) (npan*ncomp*nf*2*4 + npan*9*4)*4/3/1e6;
    fprintf('%-8s panels %4d (y <= 0: %4d) | all beta, all DOF, 50 T: %5.2f MB | beta 0, pD + pR(1,3,5), 50 T: %5.2f MB | same, y <= 0 half: %5.2f MB | half, 25 T: %5.2f MB\n', ...
        names{n}, np, nh, b(np, 3+6, 50), b(np, 4, 50), b(nh, 4, 50), b(nh, 4, 25));
end
fprintf('Core data (M, K parts, A, B, Fexc, Ffk, Fsc, all beta, 50 T) as JSON text at 8 significant digits: about %.0f kB per platform\n', ...
    (2*36*50 + 3*2*18*50 + 4*36)*15/1e3);
end

%% helpers
function p = prep(O)
H = O.hydro; St = O.Statics;
p.w = H.w(:); p.h = H.h; p.rho = H.rho; p.beta = H.beta;
p.M = St.Mmatrix; p.K = St.Kmatrix; p.Bv = H.lindrag;
p.A = H.A; p.B = H.B; p.F = conj(H.Fexc); p.Ffk = conj(H.Ffk); p.Fsc = conj(H.Fsc);
Nw = numel(H.w);
p.pD = conj(H.Pressure.p_D(1:4:end, :, Nw:-1:1));   % reversed frequency index (verified in inspect_data)
p.pR = conj(H.Pressure.p_R(1:4:end, :, Nw:-1:1));
p.g = geom(H.Pressure.XYZ); p.gg = H.g;
end

function c = at(p, T)
c.w = 2*pi/T;
c.A = iw(p.w, p.A, c.w); c.B = iw(p.w, p.B, c.w); c.F = iw(p.w, p.F(:,1,:), c.w);
c.D = -c.w^2*(p.M + c.A) + 1i*c.w*(c.B + p.Bv) + p.K;
c.X = c.D \ c.F;
end

function [pI, pD, pR] = pressures(p, T, za, c)
w = 2*pi/T; k = wnum(w, p.h, p.gg); z = p.g.cen(:,3); x = p.g.cen(:,1);
pI = za*p.rho*p.gg*cosh(k*(z + p.h))/cosh(k*p.h).*exp(-1i*k*x);          % e^{+iwt}, beta = 0
pD = za*iw(p.w, squeeze(p.pD(:,1,:)), w);
pRk = iw(p.w, p.pR, w);                               % per unit velocity
pR = pRk * (1i*w*za*c.X);                                                 % velocity phasor +i w Xi
end

function v = iw(wd, Y, w)
sz = size(Y); Y2 = reshape(Y, [], sz(end)); w = min(max(w, wd(1)), wd(end));   % held constant outside the data range
v = interp1(wd, real(Y2).', w, 'makima').' + 1i*interp1(wd, imag(Y2).', w, 'makima').';
if isreal(Y), v = real(v); end
so = sz(1:end-1); if numel(so) == 1, so = [so 1]; end
v = reshape(v, so);
end

function k = wnum(w, h, g)
k = max(w^2/g, w/sqrt(g*h));
for it = 1:100, f = g*k*tanh(k*h) - w^2; df = g*tanh(k*h) + g*k*h*sech(k*h)^2; k = k - f/df; end
end

function g = geom(XYZ)
a = XYZ(1:4:end,:); b = XYZ(2:4:end,:); c = XYZ(3:4:end,:);
g.cen = (a + b + c)/3; g.np = size(a, 1);
end

function out = ternary(c, a, b)
if c, out = a; else, out = b; end
end
