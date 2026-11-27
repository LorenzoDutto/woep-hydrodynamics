function P = woep_load(name, dataDir)
% WOEP_LOAD  Load one platform and convert its Nemoh data to the conventions of the slides.
%
%   P = woep_load('Semisub')            % also 'Spar', 'Barge'
%   P = woep_load('Semisub', folder)    % folder that holds Semisub.mat, Spar.mat, Barge.mat
%
% This is the ONLY place where the data are converted; the .mat files are not modified.
% If no folder is given, the .mat files are looked for in matlab/data/ and then in
% ../../Exercise_OffshoreStructures (the original course folder).
%
% Conventions (as in the slides and in the web tool):
%   * zeta(t) = zeta_a cos(w t) = Re{zeta_a e^{+i w t}} at O; heading beta = 0 (head waves,
%     wave travelling along +x, perpendicular to the rotor plane);
%   * Nemoh uses e^{-i w t}: every complex quantity (Fexc, Ffk, Fsc, p_D, p_R) is
%     complex-conjugated here, so that the equation of motion is solved with +i w;
%   * excitation per unit wave AMPLITUDE zeta_a (N/m, N m/m); RAO = Xi / zeta_a;
%   * the pressure arrays of the .mat files are stored with the frequency index reversed
%     with respect to hydro.w: they are flipped here, so p_D(:,:,i) belongs to hydro.w(i);
%   * p_R is the radiation pressure per unit VELOCITY of each DOF (velocity = i w Xi).
%
% Output P:
%   P.name, P.M (mass matrix about O), P.K (= Khs + Kg + Km), P.Khs, P.Kg, P.Km,
%   P.Bv (linear damping of the original model, hydro.lindrag),
%   P.hydro: converted copy of OUT.hydro (w ascending, T = 2*pi./w), with
%            A, B (radiation damping), Fexc, Ffk, Fsc (6 x 3 x Nw), ex_re/ex_im/ex_ma/ex_ph
%            (and fk_*, sc_*) recomputed, Pressure.XYZ, Pressure.p_D, Pressure.p_R,
%            and the field convention = 'e^{+iwt}'.
% Total damping used in the equation of motion: B(w) = hydro.B(:,:,i) + P.Bv.

name = char(name);   % accept "Semisub" (string) and 'Semisub' (char)
if nargin < 2 || isempty(dataDir)
    here = fileparts(mfilename('fullpath'));
    cands = {fullfile(here, 'data'), fullfile(here, '..', '..', 'Exercise_OffshoreStructures'), pwd};
    dataDir = '';
    for c = 1:numel(cands)
        if exist(fullfile(cands{c}, [name '.mat']), 'file'), dataDir = cands{c}; break, end
    end
    if isempty(dataDir)
        error('woep_load:notFound', '%s.mat not found. Put Semisub.mat, Spar.mat, Barge.mat in matlab/data/.', name);
    end
end
S = load(fullfile(dataDir, [name '.mat']));
O = S.OUT; H = O.hydro;
if isfield(H, 'convention'), error('woep_load:twice', 'data already converted'); end
assert(all(diff(H.w) > 0), 'hydro.w is expected in ascending order');

% ---- complex conjugation: e^{-iwt} (Nemoh) -> e^{+iwt} (slides)
H.Fexc = conj(H.Fexc); H.Ffk = conj(H.Ffk); H.Fsc = conj(H.Fsc);
for pre = {'ex', 'fk', 'sc'}
    F = H.(struct('ex', 'Fexc', 'fk', 'Ffk', 'sc', 'Fsc').(pre{1}));
    H.([pre{1} '_re']) = real(F); H.([pre{1} '_im']) = imag(F);
    H.([pre{1} '_ma']) = abs(F);  H.([pre{1} '_ph']) = angle(F);
end
% ---- pressure: flip the frequency index and conjugate
Nw = numel(H.w);
H.Pressure.p_D = conj(H.Pressure.p_D(:, :, Nw:-1:1));
H.Pressure.p_R = conj(H.Pressure.p_R(:, :, Nw:-1:1));
H.T = 2*pi ./ H.w;
H.convention = 'e^{+iwt}';

P.name = name;
P.M = O.Statics.Mmatrix;
P.K = O.Statics.Kmatrix;
P.Khs = O.Statics.Hydrostatics.K_hydro; P.Kg = O.Statics.Kg; P.Km = O.Statics.K_moor;
P.Bv = H.lindrag;
P.hydro = H;
P.Statics = O.Statics;
end
