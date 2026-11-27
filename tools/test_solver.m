function test_solver()
% TEST_SOLVER  Reference results for the JavaScript solver (docs/js/hydro.js).
%
% Usage, from the repository root:
%   matlab -batch "addpath tools; test_solver"
% then open tools/test_solver.html (through tools/serve.ps1, or by double-click) and read
% the agreement table. Required: relative error < 1e-6.
%
% The reference is computed independently of hydro.js, from the SAME exported data files
% (docs/data/*.js), with MATLAB interp1(..., 'makima') and the backslash solver:
%   RAO coupled (E1) and 1-DOF (E2) at the 50 Nemoh periods and on T = 3:0.05:30 s;
%   natural periods (E4 with A(w_min), one step, converged) and coupled eigen-periods;
%   wavenumbers from the dispersion relation; JONSWAP values.
% Output: tools/ref_solver.js (window.WOEP_REF).

root = fileparts(fileparts(mfilename('fullpath')));
keys = {'semisub', 'spar', 'barge'};
ref = struct();
for n = 1:3
    d = read_data(fullfile(root, 'docs', 'data', [keys{n} '.js']));
    w = d.w(:); Nw = numel(w);
    A = permute(reshape(d.A', 6, 6, Nw), [2 1 3]);      % rows were stored row-major
    B = permute(reshape(d.B', 6, 6, Nw), [2 1 3]);
    F = (d.Fexc.re + 1i*d.Fexc.im).';                    % 6 x Nw
    Bv = d.Bv; M = d.M; K = d.K;
    Tq = [d.T(:); (3:0.05:30)'];
    R = zeros(6, numel(Tq)); R1 = R;
    for q = 1:numel(Tq)
        wq = 2*pi/Tq(q);
        Aq = iw(w, A, wq); Bq = iw(w, B, wq) + Bv; Fq = iw(w, F, wq);
        D = -wq^2*(M + Aq) + 1i*wq*Bq + K;
        R(:,q) = D \ Fq;
        R1(:,q) = Fq ./ diag(D);
    end
    r = struct('T', Tq', 're', real(R)', 'im', imag(R)', 're1', real(R1)', 'im1', imag(R1)');
    % natural periods
    np = zeros(6, 3);
    for j = 1:6
        T0 = 2*pi*sqrt((M(j,j) + A(j,j,1))/K(j,j));
        T1 = 2*pi*sqrt((M(j,j) + iw(w, A(j,j,:), 2*pi/T0))/K(j,j));
        Tc = T1;
        for it = 1:500
            Tn = 2*pi*sqrt((M(j,j) + iw(w, A(j,j,:), 2*pi/Tc))/K(j,j));
            if abs(Tn - Tc) < 1e-13*Tc, Tc = Tn; break, end
            Tc = Tn;
        end
        np(j,:) = [T0 T1 Tc];
    end
    r.natural = np;
    % coupled periods on the in-plane (1,3,5) and out-of-plane (2,4,6) subsystems, as in hydro.js
    % (the hulls are symmetric about y = 0; the Nemoh A has small numerical cross terms between
    % the two groups, whose effect is reported as coupled6 for information)
    Tc = nan(6,1);
    for idx = {[1 3 5], [2 4 6]}
        t = coupled_eig(M(idx{1},idx{1}), K(idx{1},idx{1}), w, A(idx{1},idx{1},:));
        Tc(idx{1}) = t;
    end
    r.coupled = Tc';
    r.coupled6 = coupled_eig(M, K, w, A)';
    ref.(keys{n}) = r;
end
% dispersion and JONSWAP
cases = [10 100; 10 200; 30 100; 30 200; 5 100; 20 100];
kk = zeros(size(cases,1), 1);
for c = 1:size(cases,1), kk(c) = wavenumber(2*pi/cases(c,1), cases(c,2), 9.80665); end
ref.dispersion = struct('T', cases(:,1)', 'h', cases(:,2)', 'k', kk');
wj = [0.3 0.5 0.628 0.7 1.0 1.5];
ref.jonswap = struct('Hs', 5, 'Tp', 10, 'w', wj, 'S', jonswap_ref(5, 10, wj));
ref.meta = struct('generated', char(datetime('now', 'Format', 'yyyy-MM-dd HH:mm')), 'matlab', version);
txt = sprintf('/* Reference results from tools/test_solver.m (MATLAB). */\nwindow.WOEP_REF = %s;\n', jsonencode(ref));
fid = fopen(fullfile(root, 'tools', 'ref_solver.js'), 'w'); fwrite(fid, txt); fclose(fid);
fprintf('Wrote tools/ref_solver.js (%.0f kB)\n', numel(txt)/1e3);
end

function d = read_data(f)
txt = fileread(f);
i0 = strfind(txt, '= {'); i0 = i0(end) + 2;
i1 = find(txt == ';', 1, 'last') - 1;
d = jsondecode(txt(i0:i1));
end

function v = iw(wd, Y, w)
% makima in w along the last dimension, held constant outside the data range
w = min(max(w, wd(1)), wd(end));
sz = size(Y); Y2 = reshape(Y, [], sz(end));
v = interp1(wd, real(Y2).', w, 'makima').' + 1i*interp1(wd, imag(Y2).', w, 'makima').';
if isreal(Y), v = real(v); end
so = sz(1:end-1); if numel(so) == 1, so = [so 1]; end
v = reshape(v, so);
end

function Tdof = coupled_eig(M, K, w, A)
% Coupled undamped periods: eig(K, M + A(w)) iterated per mode, assigned to the dominant DOF.
A0 = A(:,:,1); n = size(M, 1);
[V, L] = eig(K, M + A0); lam = real(diag(L));
Tdof = nan(n,1);
for m = 1:n
    wm = sqrt(lam(m)); v = V(:,m);
    for it = 1:300
        [Vi, Li] = eig(K, M + iw(w, A, wm)); li = real(diag(Li));
        [~, q] = max(abs(Vi' * (M + A0) * v));
        wn = sqrt(li(q)); v = Vi(:,q);
        if abs(wn - wm) < 1e-14*wm, wm = wn; break, end
        wm = wn;
    end
    [~, j] = max(abs(v) .* sqrt(diag(M)));
    Tdof(j) = 2*pi/wm;
end
end

function k = wavenumber(w, h, g)
k = max(w^2/g, w/sqrt(g*h));
for it = 1:100, f = g*k*tanh(k*h) - w^2; df = g*tanh(k*h) + g*k*h*sech(k*h)^2; dk = f/df; k = k - dk; if abs(dk) < 1e-15*k, break, end, end
end

function S = jonswap_ref(Hs, Tp, w)
f = w/(2*pi); fp = 1/Tp; r = Tp/sqrt(Hs);
if r <= 3.6, gam = 5; elseif r > 5, gam = 1; else, gam = exp(5.75 - 1.15*r); end
sig = 0.07*(f <= fp) + 0.09*(f > fp);
Spm = 5/16*Hs^2*fp^4*f.^-5.*exp(-5/4*(fp./f).^4);
S = (1 - 0.287*log(gam)) * Spm .* gam.^exp(-(f - fp).^2 ./ (2*sig.^2*fp^2)) / (2*pi);
end
