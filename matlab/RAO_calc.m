function RAO = RAO_calc(Mmatrix, Kmatrix, hydro, Bv, TT, nh)
% RAO_calc  RAO per unit wave AMPLITUDE for a set of wave periods (corrected version).
%
%   RAO = RAO_calc(M, K, hydro, Bv, TT)       % head waves (nh = 1, beta = 0)
%
% Inputs:
%   M, K   : mass and restoring matrices about O (6x6)
%   hydro  : CONVERTED hydro struct from woep_load (e^{+iwt}); A, B, Fexc used
%   Bv     : linear damping of the original model (6x6, hydro.lindrag)
%   TT     : wave periods (s)
%   nh     : heading index (1 = beta 0, head waves; the course uses only this one)
%
% Output:
%   RAO.eta  (6 x nT) coupled solution (E1): D(w) RAO = F_exc,
%            D(w) = -w^2 (M + A(w)) + i w B(w) + K,  B = radiation damping + Bv
%   RAO.eta1 (6 x nT) uncoupled 1-DOF approximation (E2): RAO_j = F_exc,j / D_jj
%   RAO.T, RAO.w, RAO.extrapolated (true where T is outside the computed range)
%   Units: m/m for translations, rad/m for rotations (multiply by 180/pi for deg/m).
%   Response amplitude for a wave of height H: zeta_a * RAO with zeta_a = H/2.
%
% Differences from the original RAO_calc.m:
%   * data in e^{+iwt} (woep_load) solved with +i w: phases and coupled magnitudes correct;
%   * no factor 0.5: the RAO is per unit wave amplitude, not per unit wave height;
%   * no filloutliers (the original altered some excitation values);
%   * outside [w_min, w_max] the coefficients are held constant and a warning is given.

if nargin < 6, nh = 1; end
assert(isfield(hydro, 'convention') && strcmp(hydro.convention, 'e^{+iwt}'), ...
    'RAO_calc expects the converted data of woep_load');
TT = TT(:).'; nT = numel(TT);
w_d = hydro.w(:);
RAO.eta = zeros(6, nT); RAO.eta1 = zeros(6, nT);
RAO.extrapolated = false(1, nT);
for i = 1:nT
    w = 2*pi/TT(i);
    wc = min(max(w, w_d(1)), w_d(end));
    RAO.extrapolated(i) = wc ~= w;
    A = interpw(w_d, hydro.A, wc);
    B = interpw(w_d, hydro.B, wc) + Bv;                    % total damping
    F = interpw(w_d, squeeze(hydro.Fexc(:, nh, :)), wc);    % 6 x 1, per unit zeta_a
    D = -w^2*(Mmatrix + A) + 1i*w*B + Kmatrix;              % dynamic stiffness
    RAO.eta(:, i) = D \ F;                                  % (E1)
    RAO.eta1(:, i) = F ./ diag(D);                          % (E2)
end
if any(RAO.extrapolated)
    warning('RAO_calc:range', 'Some periods are outside %.1f-%.1f s: coefficients held at the end values.', 2*pi/w_d(end), 2*pi/w_d(1));
end
RAO.T = TT; RAO.w = 2*pi ./ TT;
end

function v = interpw(wd, Y, w)
% makima interpolation in w along the last dimension (real and imaginary parts separately)
sz = size(Y); Y2 = reshape(Y, [], sz(end));
v = interp1(wd, real(Y2).', w, 'makima').' + 1i*interp1(wd, imag(Y2).', w, 'makima').';
if isreal(Y), v = real(v); end
so = sz(1:end-1); if numel(so) == 1, so = [so 1]; end
v = reshape(v, so);
end
