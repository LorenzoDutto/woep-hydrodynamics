function inspect_data(dataDir)
% INSPECT_DATA  Data inspection report for the WOEP hydrodynamics exercise (Checkpoint 1).
%
% Usage, from the repository root:
%   matlab -batch "addpath tools; inspect_data"
%   matlab -batch "addpath tools; inspect_data('path/to/folder/with/mat/files')"
%
% Reads Semisub.mat, Spar.mat, Barge.mat (struct OUT) and checks, with numbers,
% the points listed in Section 2 of the project prompt:
%   1 time convention, 2 normalisation, 3 viscous damping, 4 coupling,
%   5 natural periods, 6 dispersion, 7 pressure data, 8 old plots,
% then prints the corrected RAO tables and a list of further findings.
% The report is also written to tools/inspect_report.txt.
%
% Notation (as in the slides): RAO = Xi/zeta_a, D(w) = -w^2 (M+A) + i w (B+Bv) + K,
% time convention e^{+i w t}. The Nemoh data are in e^{-i w t} (verified below),
% so complex hydrodynamic quantities are conjugated before solving with +i w.

root = fileparts(fileparts(mfilename('fullpath')));
if nargin < 1, dataDir = fullfile(root, '..', 'Exercise_OffshoreStructures'); end
rep = fullfile(root, 'tools', 'inspect_report.txt');
if exist(rep, 'file'), delete(rep); end
diary(rep); cleanup = onCleanup(@() diary('off'));

names = {'Semisub', 'Spar', 'Barge'};
OUT = cell(1, 3);
for n = 1:3
    S = load(fullfile(dataDir, [names{n} '.mat']));
    OUT{n} = S.OUT;
end
fprintf('WOEP hydrodynamics: data inspection report\nGenerated %s with MATLAB %s\nData folder: %s\n', ...
    char(datetime('now', 'Format', 'yyyy-MM-dd HH:mm')), version, strrep(dataDir, [root filesep], ''));
dofn = {'surge', 'sway', 'heave', 'roll', 'pitch', 'yaw'};
BvLin = @(H) H.lindrag;
Bv001 = diag([1e5 1e5 1e5 1e8 1e8 1e8]) * 0.01;   % Frequency_Domain_Analysis.m
Bv10  = diag([1e5 1e5 1e5 1e8 1e8 1e8]) * 10;     % plot_RAO_pressure.m

%% ------------------------------------------------------------------ 0. layout
hdr('0. Data layout');
for n = 1:3
    O = OUT{n}; H = O.hydro; St = O.Statics;
    fprintf('%-8s h = %5.0f m, rho = %g, g = %g, beta = %s deg, Nw = %d\n', names{n}, H.h, H.rho, H.g, mat2str(H.beta), numel(H.w));
    fprintf('         w ascending: %d (w(1) = %.4f rad/s, T(1) = %.1f s; T(end) = %.1f s). Pressure.w == hydro.w: %d\n', ...
        all(diff(H.w) > 0), H.w(1), H.T(1), H.T(end), isequal(H.Pressure.w, H.w));
    fprintf('         dT = %.4f s constant: %d (uniform in T, not in w)\n', H.T(1)-H.T(2), max(abs(diff(H.T, 2))) < 1e-9);
    fprintf('         max|Fexc-(Ffk+Fsc)|/max|Fexc| = %.1e; ex_re/ex_im == real/imag(Fexc): %d\n', ...
        max(abs(H.Fexc(:) - H.Ffk(:) - H.Fsc(:))) / max(abs(H.Fexc(:))), isequal(H.ex_re, real(H.Fexc)) && isequal(H.ex_im, imag(H.Fexc)));
    fprintf('         max|K-(K_hydro+Kg+K_moor)| = %.1e; diag K_moor = %s\n', ...
        max(max(abs(St.Kmatrix - St.Hydrostatics.K_hydro - St.Kg - St.K_moor))), mat2str(diag(St.K_moor)', 3));
    fprintf('         m = %.4e kg, rho*V0 = %.4e kg (ratio %.5f); z_G = %.3f m; z_B = %.3f m\n', ...
        St.Mmatrix(1,1), H.rho*St.Hydrostatics.V0, St.Mmatrix(1,1)/(H.rho*St.Hydrostatics.V0), St.Members.Device.COM(3), St.Hydrostatics.COB(3));
    fprintf('         M_15 = %.4e = m z_G (%.4e); M_55 = %.4e; I_yy,G + m(x_G^2+z_G^2) = %.4e\n', St.Mmatrix(1,5), ...
        St.Mmatrix(1,1)*St.Members.Device.COM(3), St.Mmatrix(5,5), St.Members.Device.Inertia(2,2) + St.Mmatrix(1,1)*(St.Members.Device.COM(1)^2 + St.Members.Device.COM(3)^2));
    fprintf('         lindrag diag = %s; viscdrag all zero: %d\n', mat2str(diag(H.lindrag)', 3), ~any(H.viscdrag(:)));
end

%% ------------------------------------------------------------ 1. convention
hdr('1. Time convention');
fprintf('Long-period check at T = %.0f s, beta = 0, as stored (no conjugation):\n', OUT{1}.hydro.T(1));
fprintf('%-8s %22s %22s %22s\n', '', 'F_FK,1 / |F_FK,1|', 'F_exc,1 / |F_exc,1|', 'F_exc,3 / (rho g Awp)');
for n = 1:3
    H = OUT{n}.hydro; Awp = OUT{n}.Statics.Hydrostatics.Waterplane_Area;
    f1 = H.Ffk(1,1,1); e1 = H.Fexc(1,1,1); e3 = H.Fexc(3,1,1);
    fprintf('%-8s %10.3f %+10.3fi %10.3f %+10.3fi %10.3f %+10.3fi\n', names{n}, real(f1)/abs(f1), imag(f1)/abs(f1), ...
        real(e1)/abs(e1), imag(e1)/abs(e1), real(e3)/(H.rho*H.g*Awp), imag(e3)/(H.rho*H.g*Awp));
end
fprintf(['Expected for e^{-iwt} with the wave travelling to +x: F_FK,1 ~ -i|F| (force leads zeta by 90 deg),\n' ...
         'heave ~ +rho g Awp (real, positive) in both conventions.\n\n']);

fprintf('Independent check by integrating the pressures over the Nemoh panels (Pressure.XYZ, 4 vertices per panel).\n');
G = cell(1, 3);
for n = 1:3
    H = OUT{n}.hydro; St = OUT{n}.Statics;
    G{n} = panel_geom(H.Pressure.XYZ);
    g = G{n};
    V = sum(g.cen(:,3) .* g.n(:,3) .* g.area);
    flip = V < 0;
    if flip, g.n = -g.n; g.N6 = -g.N6; V = -V; end
    G{n} = g;
    Swp = -sum(g.n(:,3) .* g.area);
    pc = pconst(H.Pressure.p_R(:,3,25), g.np) ;
    fprintf('%-8s panels %d (triangles %d); normals flipped to point into the fluid: %d\n', names{n}, g.np, sum(g.tri), flip);
    fprintf('         sum z n_z dS = %.1f m3 vs V0 = %.1f (ratio %.4f); -sum n_z dS = %.1f m2 vs A_wp = %.1f (ratio %.4f)\n', ...
        V, St.Hydrostatics.V0, V/St.Hydrostatics.V0, Swp, St.Hydrostatics.Waterplane_Area, Swp/St.Hydrostatics.Waterplane_Area);
    fprintf('         pressure identical on the 4 rows of each panel (max rel. spread): %.1e\n', pc);
end

fprintf('\n(a) Froude-Krylov force from the analytic incident pressure, F = -sum p_I N dS, vs hydro.Ffk.\n');
fprintf('    p_I = rho g Z(z) e^{s i k chi}, chi = x cos(beta) + y sin(beta), Z = cosh(k(z+h))/cosh(kh), finite-depth k.\n');
fprintf('    s = +1 is the phasor of e^{-iwt} with the wave going to +chi; s = -1 that of e^{+iwt}.\n');
fprintf('%-8s %6s %6s %16s %16s %16s\n', '', 'T (s)', 'beta', 'err s=+1', 'err s=-1', 'err conj(s=+1)');
for n = 1:3
    H = OUT{n}.hydro; g = G{n};
    for i = [1 13 25 38 50]
        for ib = 1:3
            k = wavenumber(H.w(i), H.h, H.g);
            chi = g.cen(:,1)*cosd(H.beta(ib)) + g.cen(:,2)*sind(H.beta(ib));
            Z = cosh(k*(g.cen(:,3) + H.h)) / cosh(k*H.h);
            Fp = -(g.N6 .* g.area).' * (H.rho*H.g*Z.*exp(1i*k*chi));
            Fm = -(g.N6 .* g.area).' * (H.rho*H.g*Z.*exp(-1i*k*chi));
            Fr = H.Ffk(:,ib,i);
            fprintf('%-8s %6.1f %6.0f %16.3e %16.3e %16.3e\n', names{n}, H.T(i), H.beta(ib), relerr(Fp, Fr), relerr(Fm, Fr), relerr(conj(Fp), Fr));
        end
    end
end
fprintf('    err = max over DOF j of |F_j - Ffk_j| / max(|Ffk_j|, per-type scale); see relerr().\n');

fprintf('\n(b) Radiation force from p_R: f_jk = -sum p_R,k N_j dS, compared with the candidates\n');
fprintf('    V1 = i w A - B (per unit velocity, e^{-iwt}), V2 = -i w A - B (per unit velocity, e^{+iwt}),\n');
fprintf('    X1 = w^2 A + i w B (per unit displacement, e^{-iwt}), X2 = w^2 A - i w B (per unit displacement, e^{+iwt}).\n');
fprintf('    "same" = p_R at the same frequency index as A, B; "rev" = reversed index (as in PlotPressure.m).\n');
fprintf('%-8s %6s %5s %10s %10s %10s %10s\n', '', 'T (s)', 'order', 'V1', 'V2', 'X1', 'X2');
for n = 1:3
    H = OUT{n}.hydro; g = G{n}; Nw = numel(H.w);
    for i = [1 13 25 38 50]
        for ord = 1:2
            ip = i; if ord == 2, ip = Nw - i + 1; end
            pR = H.Pressure.p_R(1:4:end, :, ip);
            f = -(g.N6 .* g.area).' * pR;
            w = H.w(i); A = H.A(:,:,i); B = H.B(:,:,i);
            C = {1i*w*A - B, -1i*w*A - B, w^2*A + 1i*w*B, w^2*A - 1i*w*B};
            e = cellfun(@(c) relerr_mat(f, c), C);
            tag = {'same', 'rev'};
            fprintf('%-8s %6.1f %5s %10.3e %10.3e %10.3e %10.3e\n', names{n}, H.T(i), tag{ord}, e);
        end
    end
end

fprintf('\n(c) Diffraction force from p_D: F = -sum p_D N dS vs hydro.Fsc, with the reversed index found in (b).\n');
fprintf('%-8s %6s %6s %12s %12s %12s %14s\n', '', 'T (s)', 'beta', 'vs Fsc', 'vs conj', 'vs Fexc', 'vs Fsc (same)');
for n = 1:3
    H = OUT{n}.hydro; g = G{n}; Nw = numel(H.w);
    for i = [1 13 25 38 50]
        for ib = 1:3
            F = -(g.N6 .* g.area).' * H.Pressure.p_D(1:4:end, ib, Nw - i + 1);
            Fs = -(g.N6 .* g.area).' * H.Pressure.p_D(1:4:end, ib, i);
            fprintf('%-8s %6.1f %6.0f %12.3e %12.3e %12.3e %14.3e\n', names{n}, H.T(i), H.beta(ib), relerr(F, H.Fsc(:,ib,i)), ...
                relerr(F, conj(H.Fsc(:,ib,i))), relerr(F, H.Fexc(:,ib,i)), relerr(Fs, H.Fsc(:,ib,i)));
        end
    end
end
fprintf('    => if "vs Fsc" is small: p_D is the diffraction (scattering) pressure per unit zeta_a, e^{-iwt}, and the\n');
fprintf('       pressure arrays are stored with the frequency index reversed with respect to Pressure.w and hydro.w.\n');

fprintf('\n(d) After conjugation (e^{+iwt}), phase of F_FK,1 and F_exc,3 at T = 30 s, beta = 0 (relative to zeta at O):\n');
for n = 1:3
    H = OUT{n}.hydro;
    fprintf('%-8s angle(conj F_FK,1) = %+7.2f deg (expect +90); angle(conj F_exc,1) = %+7.2f deg; angle(conj F_exc,3) = %+7.2f deg (expect ~0)\n', ...
        names{n}, rad2deg(angle(conj(H.Ffk(1,1,1)))), rad2deg(angle(conj(H.Fexc(1,1,1)))), rad2deg(angle(conj(H.Fexc(3,1,1)))));
end

fprintf('\n(e) Effect of mixing conventions (data in e^{-iwt}, solve with +i w B, as RAO_calc.m and exercise_dynamics.m):\n');
fprintf('    beta = 0, coupled 6x6, surge/heave/pitch. Two measures over the 50 Nemoh periods:\n');
fprintf('    "loc" = max | |RAO_mixed|/|RAO_correct| - 1 | where |RAO_correct| > 10%% of its max over T;\n');
fprintf('    "pk"  = max | |RAO_mixed| - |RAO_correct| | / max_T |RAO_correct|  (error relative to the curve peak).\n');
fprintf('    The phase is reversed in every case (phi_mixed ~ -phi_correct at long periods).\n');
BvSets = {'lindrag', 'Bv x0.01 (FDA.m)'};
for n = 1:3
    H = OUT{n}.hydro; St = OUT{n}.Statics;
    for b = 1:2
        if b == 1, Bv = BvLin(H); else, Bv = Bv001; end
        Xm = zeros(6, numel(H.w)); Xc = Xm;
        for i = 1:numel(H.w)
            Xm(:,i) = solve6(St.Mmatrix, St.Kmatrix, H.A(:,:,i), H.B(:,:,i), Bv, H.Fexc(:,1,i), H.w(i), +1);
            Xc(:,i) = solve6(St.Mmatrix, St.Kmatrix, H.A(:,:,i), H.B(:,:,i), Bv, conj(H.Fexc(:,1,i)), H.w(i), +1);
        end
        fprintf('%-8s %-17s', names{n}, BvSets{b});
        for j = [1 3 5]
            mask = abs(Xc(j,:)) > 0.1*max(abs(Xc(j,:)));
            r = abs(abs(Xm(j,mask))./abs(Xc(j,mask)) - 1); Tm = H.T(mask); [loc, im] = max(r);
            [pk, ip] = max(abs(abs(Xm(j,:)) - abs(Xc(j,:)))); pk = pk / max(abs(Xc(j,:)));
            fprintf(' | %s loc %5.1f%% (T=%4.1f) pk %5.1f%% (T=%4.1f)', dofn{j}, 100*loc, Tm(im), 100*pk, H.T(ip));
        end
        fprintf('\n');
    end
end

%% ------------------------------------------------------- 2. normalisation
hdr('2. Normalisation');
for n = 1:3
    H = OUT{n}.hydro; St = OUT{n}.Statics;
    e3 = abs(H.Fexc(3,1,1)); kAwp = H.rho*H.g*St.Hydrostatics.Waterplane_Area;
    fprintf('%-8s |F_exc,3(T=30)| = %.4e N/m, rho g A_wp = %.4e N/m (ratio %.3f); stored |OUT.RAO.eta(3,T=30,b=0)| = %.3f\n', ...
        names{n}, e3, kAwp, e3/kAwp, abs(OUT{n}.RAO.eta(3,1,1)));
end
fprintf('\nWhich recipe reproduces the stored OUT.RAO.eta? (relative error over all DOF, periods, headings;\n');
fprintf('  F = stored Fexc or conj(Fexc), s = sign of i w (B+Bv), factor 1 or 0.5, and the original RAO_calc.m with filloutliers.)\n');
addpath(fullfile(dataDir, 'Tools', 'Utils'));
for n = 1:3
    H = OUT{n}.hydro; St = OUT{n}.Statics; Rs = OUT{n}.RAO.eta;
    best = inf; bestTag = '';
    Bvs = {BvLin(H), Bv001, Bv10/10*0, Bv10}; BvNames = {'lindrag', 'x0.01', 'zero', 'x10'};
    for b = 1:numel(Bvs)
        for s = [1 -1]
            for cj = 0:1
                for fac = [1 0.5]
                    X = zeros(6, numel(H.w), 3);
                    for ib = 1:3
                        for i = 1:numel(H.w)
                            F = H.Fexc(:,ib,i); if cj, F = conj(F); end
                            X(:,i,ib) = fac * solve6(St.Mmatrix, St.Kmatrix, H.A(:,:,i), H.B(:,:,i), Bvs{b}, F, H.w(i), s);
                        end
                    end
                    e = norm(X(:) - Rs(:)) / norm(Rs(:));
                    tag = sprintf('Bv=%s, s=%+d, F=%s, factor %.1f', BvNames{b}, s, ternary(cj, 'conj', 'raw'), fac);
                    if e < best, best = e; bestTag = tag; end
                end
            end
        end
    end
    fprintf('%-8s best clean recipe: %s -> rel. err %.2e\n', names{n}, bestTag, best);
    % the original function
    for b = [1 2]
        R = RAO_calc(St.Mmatrix, St.Kmatrix, H, Bvs{b}, H.T);
        e = norm(R.eta(:) - Rs(:)) / norm(Rs(:));
        e2 = norm(2*R.eta(:) - Rs(:)) / norm(Rs(:));
        fprintf('%-8s original RAO_calc.m, Bv=%s: rel. err %.2e; with factor 2 (per zeta_a): %.2e\n', names{n}, BvNames{b}, e, e2);
    end
end
fprintf('\nfilloutliers inside RAO_calc.m (applied repeatedly to ex_re, ex_im inside the period loop): change of Fexc\n');
for n = 1:3
    H = OUT{n}.hydro; H2 = H;
    for it = 1:numel(H.w)   % replicate the repeated in-loop application for nh = 1..3
        for nh = 1:3
            for gdl = 1:6
                H2.ex_re(gdl,nh,:) = filloutliers(H2.ex_re(gdl,nh,:), 'linear', 'movmean', 30);
                H2.ex_im(gdl,nh,:) = filloutliers(H2.ex_im(gdl,nh,:), 'linear', 'movmean', 30);
            end
        end
    end
    F2 = H2.ex_re + 1i*H2.ex_im;
    ch = abs(F2 - H.Fexc) ./ max(abs(H.Fexc), [], 3);
    [mx, idx] = max(ch(:)); [j, ib, i] = ind2sub(size(ch), idx);
    fprintf('%-8s entries changed: %d of %d; largest change %.1f%% of max|F_%s| (beta=%d, T=%.1f s)\n', names{n}, ...
        nnz(ch > 1e-12), numel(ch), 100*mx, dofn{j}, H.beta(ib), H.T(i));
end
rmpath(fullfile(dataDir, 'Tools', 'Utils'));

%% ------------------------------------------------------ 3. viscous damping
hdr('3. Viscous damping B_v');
fprintf('Bv(Frequency_Domain_Analysis.m) = diag(%s); Bv(plot_RAO_pressure.m) = diag(%s); lindrag = diag(%s)\n', ...
    mat2str(diag(Bv001)', 3), mat2str(diag(Bv10)', 3), mat2str(diag(OUT{1}.hydro.lindrag)', 3));
fprintf('Equivalent damping ratio zeta_j = Bv_jj / (2 sqrt(K_jj (M_jj + A_jj(w_j)))), with w_j from the iterated (E4);\n');
fprintf('radiation ratio zeta_rad = B_jj(w_j) / (2 sqrt(...)); A, B held at w_min for w_j < w_min.\n');
fprintf('%-8s %-6s %9s %11s %11s %11s %11s\n', '', 'DOF', 'T_j (s)', 'zeta_lin', 'zeta_x0.01', 'zeta_rad', 'B_jj/Bv_jj');
TnIt = cell(1,3);
for n = 1:3
    H = OUT{n}.hydro; St = OUT{n}.Statics;
    TnIt{n} = zeros(6,1);
    for j = [1 3 5]
        Tj = natper_iter(St.Mmatrix(j,j), St.Kmatrix(j,j), H, j, 100);
        TnIt{n}(j) = Tj;
        wj = 2*pi/Tj;
        Aj = interp_w(H.w, H.A(j,j,:), wj); Bj = interp_w(H.w, H.B(j,j,:), wj);
        den = 2*sqrt(St.Kmatrix(j,j)*(St.Mmatrix(j,j) + Aj));
        fprintf('%-8s %-6s %9.2f %10.2f%% %10.4f%% %10.3f%% %11.3g\n', names{n}, dofn{j}, Tj, 100*H.lindrag(j,j)/den, 100*Bv001(j,j)/den, 100*Bj/den, Bj/H.lindrag(j,j));
    end
end
fprintf('\nCoupled pitch RAO peak (beta = 0) for the two B_v choices, fine grid T in [3, 30] s:\n');
for n = 1:3
    H = OUT{n}.hydro; St = OUT{n}.Statics;
    Tf = linspace(3, 30, 2701);
    for b = 1:2
        if b == 1, Bv = BvLin(H); else, Bv = Bv001; end
        X = rao_curve(St, H, Bv, 1, Tf, true);
        [pk, ip] = max(abs(X(5,:)));
        fprintf('%-8s %-17s max |RAO_5| = %8.3f deg/m at T = %5.2f s\n', names{n}, BvSets{b}, rad2deg(pk), Tf(ip));
    end
end

%% ------------------------------------------------------------- 4. coupling
hdr('4. Coupling: 1-DOF (E2) vs coupled (E1), pitch, beta = 0, Bv = lindrag');
cases = {2, 30; 3, 21; 3, OUT{3}.hydro.T(17); 1, 27; 2, 20};
for c = 1:size(cases, 1)
    n = cases{c,1}; Tq = cases{c,2}; H = OUT{n}.hydro; St = OUT{n}.Statics;
    [X, X1] = rao_at(St, H, BvLin(H), 1, Tq, true);
    fprintf('%-8s T = %6.2f s: |RAO_5| coupled %7.3f deg/m (phase %+7.1f), 1-DOF %7.3f deg/m (phase %+7.1f)\n', names{n}, Tq, ...
        rad2deg(abs(X(5))), rad2deg(angle(X(5))), rad2deg(abs(X1(5))), rad2deg(angle(X1(5))));
end
fprintf('\nCoupling terms about O at T = 20 s (dimensional):\n');
for n = 1:3
    H = OUT{n}.hydro; St = OUT{n}.Statics; w = 2*pi/20;
    A = interp_w(H.w, H.A, w); B = interp_w(H.w, H.B, w);
    fprintf('%-8s M_15 = %+.3e  A_15 = %+.3e  B_15 = %+.3e  K_15 = %+.1e  K_35 = %+.1e  | A_51/A_15 = %.3f\n', names{n}, ...
        St.Mmatrix(1,5), A(1,5), B(1,5), St.Kmatrix(1,5), St.Kmatrix(3,5), A(5,1)/A(1,5));
end

%% ------------------------------------------------------- 5. natural periods
hdr('5. Natural periods (s)');
fprintf('(i) E4 with A_jj(w_min) (T = 30 s); (ii) one fixed-point step from (i); (iii) converged fixed point;\n');
fprintf('(iv) E4 with A_jj(w_max); (v) coupled undamped eigenproblem det[K - w^2 (M + A(w))] = 0 (A held at A(w_min) below w_min);\n');
fprintf('(vi) coupled eigenproblem with A(w_min) fixed; (vii) OUT.Tn; (viii) peak of coupled |RAO_j| in [3, 30] s, Bv = lindrag, beta = 0.\n');
for n = 1:3
    H = OUT{n}.hydro; St = OUT{n}.Statics; M = St.Mmatrix; K = St.Kmatrix;
    Tv = coupled_eig(M, K, H, true); Tf = coupled_eig(M, K, H, false);
    Tfine = linspace(3, 30, 2701);
    X = rao_curve(St, H, BvLin(H), 1, Tfine, true);
    fprintf('\n%s\n%-6s %8s %8s %8s %8s %8s %8s %8s %8s\n', names{n}, 'DOF', '(i)', '(ii)', '(iii)', '(iv)', '(v)', '(vi)', '(vii)', '(viii)');
    for j = 1:6
        T1 = 2*pi*sqrt((M(j,j) + H.A(j,j,1)) / K(j,j));
        T2 = 2*pi*sqrt((M(j,j) + interp_w(H.w, H.A(j,j,:), 2*pi/T1)) / K(j,j));
        T3 = natper_iter(M(j,j), K(j,j), H, j, 200);
        T4 = 2*pi*sqrt((M(j,j) + H.A(j,j,end)) / K(j,j));
        pk = NaN;
        if any(j == [1 3 5])
            a = abs(X(j,:)); ip = find(a(2:end-1) > a(1:end-2) & a(2:end-1) > a(3:end)) + 1;
            if ~isempty(ip), [~, q] = max(a(ip)); pk = Tfine(ip(q)); end
        end
        fprintf('%-6s %8.2f %8.2f %8.2f %8.2f %8.2f %8.2f %8.2f %8.2f\n', dofn{j}, T1, T2, T3, T4, Tv(j), Tf(j), OUT{n}.Tn(j), pk);
    end
end
fprintf('\nHow was OUT.Tn computed? max relative difference to each candidate:\n');
for n = 1:3
    H = OUT{n}.hydro; St = OUT{n}.Statics; M = St.Mmatrix; K = St.Kmatrix; Tn = OUT{n}.Tn(:);
    c1 = 2*pi*sqrt((diag(M) + diag(H.A(:,:,1))) ./ diag(K));
    c4 = 2*pi*sqrt((diag(M) + diag(H.A(:,:,end))) ./ diag(K));
    c0 = 2*pi*sqrt(diag(M) ./ diag(K));
    c6 = coupled_eig(M, K, H, false);
    c7 = zeros(6,1); for j = 1:6, c7(j) = natper_iter(M(j,j), K(j,j), H, j, 200); end
    fprintf('%-8s diag A(w_min) %.1e | diag A(w_max) %.1e | no A %.1e | coupled A(w_min) %.1e | diag iterated %.1e\n', names{n}, ...
        max(abs(c1./Tn-1)), max(abs(c4./Tn-1)), max(abs(c0./Tn-1)), max(abs(c6(:)./Tn-1)), max(abs(c7./Tn-1)));
end
fprintf('\nexercise_dynamics.m uses rounded data: compare with Mmatrix / Kmatrix (semisub)\n');
H = OUT{1}.hydro; St = OUT{1}.Statics;
m = 1.6e7; zG = 3.6; Iy = 4.3e10; M55s = Iy + m*zG^2;
K55s = -m*H.g*zG + H.rho*H.g*(St.Hydrostatics.V0*St.Hydrostatics.COB(3) + St.Hydrostatics.Waterplane_Inertia(1,1));
fprintf('M_55 script %.4e vs Mmatrix %.4e (%+.2f%%); K_55 script %.4e vs Kmatrix %.4e (%+.2f%%); T_5 script %.2f s vs %.2f s\n', ...
    M55s, St.Mmatrix(5,5), 100*(M55s/St.Mmatrix(5,5)-1), K55s, St.Kmatrix(5,5), 100*(K55s/St.Kmatrix(5,5)-1), ...
    2*pi*sqrt((M55s + H.A(5,5,1))/K55s), 2*pi*sqrt((St.Mmatrix(5,5) + H.A(5,5,1))/St.Kmatrix(5,5)));
fprintf('K_55 split (N m/rad): K_hs,55 + K_g,55 + K_m,55\n');
for n = 1:3
    St = OUT{n}.Statics;
    fprintf('%-8s %+.4e %+.4e %+.4e = %+.4e\n', names{n}, St.Hydrostatics.K_hydro(5,5), St.Kg(5,5), St.K_moor(5,5), St.Kmatrix(5,5));
end

%% -------------------------------------------------------------- 6. waves
hdr('6. Waves: finite-depth dispersion w^2 = g k tanh(kh)');
fprintf('%6s %6s %12s %12s %8s %12s\n', 'T (s)', 'h (m)', 'L deep (m)', 'L (m)', 'kh', 'L/L_deep');
for h = [100 200]
    for T = [5 10 15 20 27 30]
        w = 2*pi/T; k = wavenumber(w, h, 9.80665); Ld = 9.80665*T^2/(2*pi);
        fprintf('%6.1f %6.0f %12.1f %12.1f %8.3f %12.4f\n', T, h, Ld, 2*pi/k, k*h, 2*pi/k/Ld);
    end
end
fprintf('Decay factor at the semisub keel (z = -18 m, h = 100 m, T = 30 s): finite depth k: %.3f, deep-water k (as PlotPressure.m): %.3f\n', ...
    cosh(wavenumber(2*pi/30,100,9.80665)*(82))/cosh(wavenumber(2*pi/30,100,9.80665)*100), ...
    cosh(4*pi^2/9.80665/900*82)/cosh(4*pi^2/9.80665/900*100));

%% ----------------------------------------------------------- 7. pressure
hdr('7. Pressure data');
fprintf('See 1(b), 1(c): normalisation of p_R and p_D, and the frequency order. Point counts and sizes:\n');
for n = 1:3
    H = OUT{n}.hydro;
    fprintf('%-8s XYZ %d rows = %d panels x 4 vertices (first vertex repeated for triangles); p_D %s, p_R %s\n', names{n}, ...
        size(H.Pressure.XYZ,1), G{n}.np, mat2str(size(H.Pressure.p_D)), mat2str(size(H.Pressure.p_R)));
    fprintf('         panels with |y| <= 2 m: %d; centroid y range [%.1f, %.1f]\n', sum(abs(G{n}.cen(:,2)) <= 2), min(G{n}.cen(:,2)), max(G{n}.cen(:,2)));
end

%% ---------------------------------------------------------- 8. old plots
hdr('8. Added mass magnitudes');
for n = 1:3
    H = OUT{n}.hydro; St = OUT{n}.Statics;
    fprintf('%-8s A_11(T=30) = %.3e kg, A_11(T=3) = %.3e kg, rho V0 = %.3e kg; A_33(T=30) = %.3e kg; A_55(T=30) = %.3e kg m^2\n', ...
        names{n}, H.A(1,1,1), H.A(1,1,end), H.rho*St.Hydrostatics.V0, H.A(3,3,1), H.A(5,5,1));
end

%% ------------------------------------------------------------ 9. tables
hdr('9. Corrected RAOs: conj(data), +i w, RAO = Xi/zeta_a, Bv = lindrag, beta = 0, makima in w');
Tq = [10 15 20 27 30];
for n = 1:3
    H = OUT{n}.hydro; St = OUT{n}.Statics;
    fprintf('\n%s\n%6s | %-29s | %-29s | %-29s\n', names{n}, 'T (s)', 'surge |RAO| m/m, phase deg', 'heave |RAO| m/m, phase deg', 'pitch |RAO| deg/m, phase deg');
    for mode = 1:2
        fprintf('  %s\n', ternary(mode == 1, 'coupled 6x6 (E1)', '1-DOF (E2)'));
        for T = Tq
            [X, X1] = rao_at(St, H, BvLin(H), 1, T, true);
            if mode == 2, X = X1; end
            fprintf('%6.1f | %12.4f %+12.1f    | %12.4f %+12.1f    | %12.4f %+12.1f\n', T, abs(X(1)), rad2deg(angle(X(1))), ...
                abs(X(3)), rad2deg(angle(X(3))), rad2deg(abs(X(5))), rad2deg(angle(X(5))));
        end
    end
end

%% ---------------------------------------------------- 10. other checks
hdr('10. Other checks');
for n = 1:3
    H = OUT{n}.hydro; St = OUT{n}.Statics;
    Bd = zeros(6, numel(H.w)); Ad = Bd;
    for j = 1:6, Bd(j,:) = squeeze(H.B(j,j,:)); Ad(j,:) = squeeze(H.A(j,j,:)); end
    asymA = 0; asymB = 0;
    for i = 1:numel(H.w)
        asymA = max(asymA, norm(H.A(:,:,i) - H.A(:,:,i).', 'fro') / norm(H.A(:,:,i), 'fro'));
        asymB = max(asymB, norm(H.B(:,:,i) - H.B(:,:,i).', 'fro') / norm(H.B(:,:,i), 'fro'));
    end
    fprintf('%-8s min diag B / max diag B per DOF: %s\n', names{n}, mat2str(min(Bd, [], 2)' ./ max(Bd, [], 2)', 3));
    for j = 1:6
        neg = find(Bd(j,:) < 0);
        if ~isempty(neg), fprintf('         B_%d%d < 0 at T = %s s (min %.3g)\n', j, j, mat2str(H.T(neg), 3), min(Bd(j,:))); end
    end
    fprintf('         min diag A > 0: %d; max rel. asymmetry A %.1e, B %.1e\n', all(Ad(:) > 0), asymA, asymB);
    [Xh, ~] = rao_at(St, H, BvLin(H), 1, 30, true); [Xl, ~] = rao_at(St, H, BvLin(H), 1, 3, true);
    fprintf('         |RAO_3| at T = 30 s: %.3f, at T = 3 s: %.4f\n', abs(Xh(3)), abs(Xl(3)));
    f3 = squeeze(abs(H.Fexc(3,1,:))); ip = find(f3(2:end-1) < f3(1:end-2) & f3(2:end-1) < f3(3:end)) + 1;
    fprintf('         local minima of |F_exc,3| (beta = 0): T = %s s, |F| = %s N/m\n', mat2str(H.T(ip), 3), mat2str(f3(ip)', 3));
    % yaw: excitation relative to the others
    fprintf('         max |F_exc,6| (beta = 0, 45): %.2e, %.2e N m/m\n', max(abs(H.Fexc(6,1,:))), max(abs(H.Fexc(6,2,:))));
    % smoothness: largest second difference relative to range, per diag
    sp = zeros(1, 6);
    for j = 1:6, y = Bd(j,:); sp(j) = max(abs(diff(y, 2))) / (max(y) - min(y)); end
    fprintf('         roughness of B_jj(T) (max |2nd diff| / range): %s\n', mat2str(sp, 2));
end
fprintf('\nJONSWAP (JSpectrum.m): 4 sqrt(m0) / Hs for a few sea states (m0 = int S dw, w in [0.01, 10] rad/s):\n');
addpath(fullfile(dataDir, 'Tools', 'Utils'));
wq = linspace(0.01, 10, 20000);
for st = [2 6; 5 10; 10 14]'
    Sj = JSpectrum(st(1), st(2), wq);
    Sc = jonswap_ref(st(1), st(2), wq);
    Sone = arrayfun(@(x) JSpectrum(st(1), st(2), x), wq);   % scalar calls: the exponent is then evaluated correctly
    fprintf('   Hs = %4.1f m, Tp = %4.1f s: JSpectrum (vector w) 4 sqrt(m0)/Hs = %.4f; JSpectrum (scalar w) %.4f; reference %.4f\n', ...
        st(1), st(2), 4*sqrt(trapz(wq, Sj))/st(1), 4*sqrt(trapz(wq, Sone))/st(1), 4*sqrt(trapz(wq, Sc))/st(1));
end
fprintf('   Cause: gammaAlpha uses "/" (mrdivide) instead of "./": with a vector w the exponent collapses to one scalar.\n');
fprintf('\nFirst irregular frequency estimates (interior Dirichlet eigenvalue of the waterplane, w^2 = g kappa coth(kappa d)):\n');
irr = {'Barge (52 m square, d = 7 m)', sqrt(2)*pi/52, 7; 'Semisub column (D = 13 m, d = 18 m)', 2.4048/6.5, 18; ...
       'Semisub centre column (D = 12 m, d = 18 m)', 2.4048/6, 18; 'Spar (D = 16 m, d = 105 m)', 2.4048/8, 105};
for q = 1:size(irr, 1)
    wi = sqrt(9.80665*irr{q,2}*coth(irr{q,2}*irr{q,3}));
    fprintf('   %-45s T_irr = %.2f s\n', irr{q,1}, 2*pi/wi);
end
rmpath(fullfile(dataDir, 'Tools', 'Utils'));
fprintf('\nDone.\n');
end

%% ================================================================ helpers
function hdr(s)
fprintf('\n%s\n%s\n', s, repmat('=', 1, numel(s)));
end

function out = ternary(c, a, b)
if c, out = a; else, out = b; end
end

function k = wavenumber(w, h, g)
% Finite-depth dispersion w^2 = g k tanh(k h), Newton iteration.
k = max(w^2/g, w/sqrt(g*h));
for it = 1:100
    f = g*k*tanh(k*h) - w^2;
    df = g*tanh(k*h) + g*k*h*sech(k*h)^2;
    dk = f/df; k = k - dk;
    if abs(dk) < 1e-14*k, break, end
end
end

function v = interp_w(wd, Y, w)
% Shape-preserving (makima) interpolation in w along the last dimension of Y.
% Held constant outside [w_min, w_max] (callers flag that case).
sz = size(Y); nw = sz(end); Y2 = reshape(Y, [], nw);
if w <= wd(1), v = Y2(:,1);
elseif w >= wd(end), v = Y2(:,end);
else
    v = interp1(wd(:), real(Y2).', w, 'makima').' + 1i*interp1(wd(:), imag(Y2).', w, 'makima').';
    if isreal(Y), v = real(v); end
end
so = sz(1:end-1); if numel(so) == 1, so = [so 1]; end
v = reshape(v, so);
end

function X = solve6(M, K, A, B, Bv, F, w, s)
% D(w) Xi = F, with D = -w^2 (M+A) + s i w (B+Bv) + K (s = +1 for e^{+iwt}).
D = -w^2*(M + A) + 1i*s*w*(B + Bv) + K;
X = D \ F;
end

function [X, X1] = rao_at(St, H, Bv, ib, T, conjugate)
% Coupled (E1) and 1-DOF (E2) RAO at period T, heading index ib (e^{+iwt}).
w = 2*pi/T;
A = interp_w(H.w, H.A, w); B = interp_w(H.w, H.B, w);
F = interp_w(H.w, H.Fexc(:,ib,:), w); if conjugate, F = conj(F); end
D = -w^2*(St.Mmatrix + A) + 1i*w*(B + Bv) + St.Kmatrix;
X = D \ F;
X1 = F ./ diag(D);
end

function X = rao_curve(St, H, Bv, ib, Tv, conjugate)
X = zeros(6, numel(Tv));
for q = 1:numel(Tv), X(:,q) = rao_at(St, H, Bv, ib, Tv(q), conjugate); end
end

function T = natper_iter(Mjj, Kjj, H, j, nit)
% Fixed-point iteration T <- 2 pi sqrt((M_jj + A_jj(2 pi/T))/K_jj), A held constant outside the data range.
T = 2*pi*sqrt((Mjj + H.A(j,j,1)) / Kjj);
for it = 1:nit
    Tn = 2*pi*sqrt((Mjj + interp_w(H.w, H.A(j,j,:), 2*pi/T)) / Kjj);
    if abs(Tn - T) < 1e-10*T, T = Tn; break, end
    T = Tn;
end
end

function Tdof = coupled_eig(M, K, H, freqdep)
% Undamped coupled natural periods, assigned to the DOF that dominates each mode
% (largest |v_j| sqrt(M_jj)). freqdep: solve det[K - w^2 (M + A(w))] = 0 for each
% mode by fixed-point iteration on w; otherwise use A(w_min).
A0 = H.A(:,:,1);
[V, L] = eig(K, M + A0); lam = real(diag(L)); w = sqrt(lam);
Tdof = nan(6,1);
for m = 1:6
    wm = w(m); v = V(:,m);
    if freqdep
        for it = 1:200
            [Vi, Li] = eig(K, M + interp_w(H.w, H.A, wm));
            li = real(diag(Li));
            [~, q] = max(abs(Vi' * (M + A0) * v));   % follow the same mode shape
            wn = sqrt(li(q)); v = Vi(:,q);
            if abs(wn - wm) < 1e-12*wm, wm = wn; break, end
            wm = wn;
        end
    end
    [~, j] = max(abs(v) .* sqrt(diag(M)));
    if isnan(Tdof(j)), Tdof(j) = 2*pi/wm; else, Tdof(find(isnan(Tdof), 1)) = 2*pi/wm; end
end
end

function S = jonswap_ref(Hs, Tp, w)
% JONSWAP as in IEC TS 62600-2 Annex C (same formula as JSpectrum.m, element-wise), S in m^2 s/rad.
f = w/(2*pi); fp = 1/Tp;
r = Tp/sqrt(Hs);
if r <= 3.6, gam = 5; elseif r > 5, gam = 1; else, gam = exp(5.75 - 1.15*r); end
sig = 0.07*(f <= fp) + 0.09*(f > fp);
Spm = 5/16*Hs^2*fp^4*f.^-5.*exp(-5/4*(fp./f).^4);
S = (1 - 0.287*log(gam)) * Spm .* gam.^exp(-(f - fp).^2 ./ (2*sig.^2*fp^2)) / (2*pi);
end

function g = panel_geom(XYZ)
% Nemoh panels stored as 4 consecutive rows (a, b, c, d); triangles have d == a.
a = XYZ(1:4:end,:); b = XYZ(2:4:end,:); c = XYZ(3:4:end,:); d = XYZ(4:4:end,:);
g.tri = vecnorm(d - a, 2, 2) < 1e-9;
Av = 0.5*cross(c - a, d - b, 2);
g.cen = (a + b + c + d)/4;
g.cen(g.tri,:) = (a(g.tri,:) + b(g.tri,:) + c(g.tri,:))/3;
g.area = vecnorm(Av, 2, 2);
g.n = Av ./ max(g.area, eps);
g.N6 = [g.n, cross(g.cen, g.n, 2)];
g.np = size(a, 1);
end

function s = pconst(p, np)
P = reshape(p, 4, np);
s = max(max(abs(P - P(1,:)))) / max(abs(p));
end

function e = relerr(F, R)
% Max over DOF of |F_j - R_j|, normalised by the largest |R| of the same type
% (forces j = 1..3, moments j = 4..6), so that zero entries do not blow up.
sF = max(abs(R(1:3))); sM = max(abs(R(4:6)));
e = max([abs(F(1:3) - R(1:3)) / sF; abs(F(4:6) - R(4:6)) / sM]);
end

function e = relerr_mat(F, C)
% Relative error over the diagonal blocks, each block normalised by its own scale.
d = abs(F - C);
e = max([max(max(d(1:3,1:3)))/max(max(abs(C(1:3,1:3)))), max(max(d(4:6,4:6)))/max(max(abs(C(4:6,4:6))))]);
end
