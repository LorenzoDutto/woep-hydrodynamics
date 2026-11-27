function export_data(dataDir)
% EXPORT_DATA  Write the data files of the web tool from Semisub.mat, Spar.mat, Barge.mat.
%
% Usage, from the repository root:
%   matlab -batch "addpath tools; export_data"
%   matlab -batch "addpath tools; export_data('path/to/folder/with/mat/files')"
%
% Output (loaded with <script> tags, so the page works from file:// with no server):
%   docs/data/<platform>.js           window.WOEP_DATA.<platform> = {...}      core data
%   docs/data/pressure_<platform>.js  window.WOEP_PRESSURE.<platform> = {...}  lazy-loaded
%
% What is done to the Nemoh data (verified in tools/inspect_data.m):
%   * head waves only: heading beta = 0 (wave travelling along +x, perpendicular to the rotor plane);
%   * frequencies in ascending w (hydro.w is already ascending; T is descending);
%   * time convention changed from e^{-iwt} (Nemoh) to e^{+iwt} (slides): every complex
%     quantity (Fexc, Ffk, Fsc, p_D, p_R) is complex-conjugated;
%   * the pressure arrays are stored with the frequency index reversed with respect to
%     Pressure.w and hydro.w: they are flipped here;
%   * pressure: one value per panel (the 4 rows of a panel are identical), panels with
%     centroid y <= 0 only (the hulls are symmetric about y = 0), p_D and p_R of surge,
%     heave and pitch (sway, roll, yaw are zero for head waves), float32, base64.
% Units: SI. A in kg (translations) and kg m^2 (rotations), B in N s/m and N m s/rad,
% excitation per unit wave amplitude zeta_a in N/m and N m/m, p_D in Pa/m, p_R in Pa/(m/s)
% or Pa/(rad/s).

root = fileparts(fileparts(mfilename('fullpath')));
if nargin < 1, dataDir = fullfile(root, '..', 'Exercise_OffshoreStructures'); end
outDir = fullfile(root, 'docs', 'data');
if ~exist(outDir, 'dir'), mkdir(outDir); end
names = {'Semisub', 'Spar', 'Barge'};
keys = {'semisub', 'spar', 'barge'};
% Freeboard and turbine geometry for drawing only, from the reference designs of the
% Hydrostatics Lab (github.com/LorenzoDutto/woep-hydrostatics, README section 2).
draw = struct( ...
    'semisub', struct('freeboard', 15, 'towerBase', 15), ...
    'spar',    struct('freeboard', 15, 'towerBase', 15), ...
    'barge',   struct('freeboard', 7,  'towerBase', 15));   % barge: 8 m pedestal on the deck
turbine = struct('hubHeight', 150, 'overhang', 10, 'rotorRadius', 121, ...
    'towerBaseDiameter', 10, 'towerTopDiameter', 6.5);     % drawing only
stamp = char(datetime('now', 'Format', 'yyyy-MM-dd'));

fprintf('%-8s %12s %12s\n', 'platform', 'core (kB)', 'pressure (kB)');
for n = 1:3
    S = load(fullfile(dataDir, [names{n} '.mat'])); O = S.OUT; H = O.hydro; St = O.Statics;
    Nw = numel(H.w); assert(all(diff(H.w) > 0), 'hydro.w must be ascending');
    ib = find(H.beta == 0, 1); assert(~isempty(ib), 'beta = 0 not found');
    d = struct();
    d.meta = struct('source', [names{n} '.mat'], 'exported', stamp, 'tool', 'tools/export_data.m', ...
        'convention', 'e^{+i w t}: Nemoh e^{-i w t} data complex-conjugated; zeta(t) = zeta_a cos(w t) at O; heading beta = 0 (head waves, along +x)', ...
        'units', 'SI; A kg or kg m2, B N s/m or N m s/rad; F per unit zeta_a (N/m, N m/m); angles in rad', ...
        'frame', 'origin O at SWL on the platform axis, x downwind (wave direction), z up; DOF surge sway heave roll pitch yaw');
    d.name = names{n};
    d.h = H.h; d.rho = H.rho; d.g = H.g;
    d.w = H.w(:)'; d.T = 2*pi ./ d.w;
    d.M = double(St.Mmatrix); d.K = double(St.Kmatrix);
    d.Khs = double(St.Hydrostatics.K_hydro); d.Kg = double(St.Kg); d.Km = double(St.K_moor);
    d.Bv = double(H.lindrag);                                   % linear damping of the original model (lindrag)
    d.A = double(reshape(permute(H.A, [3 2 1]), Nw, 36));   % the .mat arrays are single precision       % row i: A(:,:,i) row-major
    d.B = double(reshape(permute(H.B, [3 2 1]), Nw, 36));
    cplx = @(F) struct('re', double(real(conj(squeeze(F(:, ib, :)))))', 'im', double(imag(conj(squeeze(F(:, ib, :)))))');  % Nw x 6
    d.Fexc = cplx(H.Fexc); d.Ffk = cplx(H.Ffk); d.Fd = cplx(H.Fsc);
    d.hydrostatics = struct('V0', St.Hydrostatics.V0, 'COB', St.Hydrostatics.COB(:)', ...
        'Awp', St.Hydrostatics.Waterplane_Area, 'Iwp', St.Hydrostatics.Waterplane_Inertia, ...
        'mass', St.Members.Device.Mass, 'COM', St.Members.Device.COM(:)');
    % ---- hull panels (Nemoh panels: 4 rows per panel, triangles repeat the first vertex)
    X = H.Pressure.XYZ; a = X(1:4:end,:); b = X(2:4:end,:); c = X(3:4:end,:);
    cen = (a + b + c)/3;
    keep = cen(:,2) <= 1e-6;
    % silhouette in the x-z plane (all panels), for the drawings of the floater
    sil = silhouette_xz(a, b, c, draw.(keys{n}).freeboard);
    d.drawing = struct('silhouette', {sil}, 'freeboard', draw.(keys{n}).freeboard, ...
        'towerBase', draw.(keys{n}).towerBase, 'turbine', turbine, ...
        'source', 'freeboard and turbine dimensions: reference designs of the Hydrostatics Lab (drawing only)');
    core = sprintf(['/* %s: core data of the Floating Wind Hydrodynamics Lab.\n' ...
        '   Generated by tools/export_data.m on %s from %s. Do not edit by hand. */\n' ...
        'window.WOEP_DATA = window.WOEP_DATA || {};\nwindow.WOEP_DATA.%s = %s;\n'], ...
        names{n}, stamp, [names{n} '.mat'], keys{n}, jsonencode(d));
    write_text(fullfile(outDir, [keys{n} '.js']), core);
    % ---- pressure
    rev = Nw:-1:1;                                      % stored reversed in frequency
    pD = conj(squeeze(H.Pressure.p_D(1:4:end, ib, rev)));          % np x Nw
    pR = conj(H.Pressure.p_R(1:4:end, [1 3 5], rev));              % np x 3 x Nw
    pD = pD(keep, :); pR = pR(keep, :, :);
    np = nnz(keep);
    V = [a(keep,:), b(keep,:), c(keep,:)]';                         % 9 x np
    PD = zeros(2, np, Nw, 'single'); PD(1,:,:) = real(pD); PD(2,:,:) = imag(pD);      % [re/im, panel, w]
    PR = zeros(2, np, 3, Nw, 'single');                                                % [re/im, panel, dof, w]
    PR(1,:,:,:) = real(pR); PR(2,:,:,:) = imag(pR);
    p = struct('meta', struct('layout', ['verts: float32 [panel][vertex a,b,c][x,y,z]; ' ...
        'pD: float32 [w][panel][re,im] in Pa per m of zeta_a; pR: float32 [w][dof surge,heave,pitch][panel][re,im] ' ...
        'in Pa per unit velocity (m/s or rad/s); e^{+i w t}; w ascending as in the core file'], ...
        'panels', 'Nemoh panels with centroid y <= 0 (half hull; symmetric about y = 0)', 'exported', stamp), ...
        'np', np, 'w', d.w, 'verts', b64(single(V(:))), 'pD', b64(PD(:)), 'pR', b64(PR(:)));
    pres = sprintf(['/* %s: hull pressure data of the Floating Wind Hydrodynamics Lab (lazy-loaded).\n' ...
        '   Generated by tools/export_data.m on %s from %s. Do not edit by hand. */\n' ...
        'window.WOEP_PRESSURE = window.WOEP_PRESSURE || {};\nwindow.WOEP_PRESSURE.%s = %s;\n'], ...
        names{n}, stamp, [names{n} '.mat'], keys{n}, jsonencode(p));
    write_text(fullfile(outDir, ['pressure_' keys{n} '.js']), pres);
    fprintf('%-8s %12.0f %12.0f   (%d panels of %d)\n', names{n}, numel(core)/1e3, numel(pres)/1e3, np, size(a,1));
end
end

function s = b64(x)
s = matlab.net.base64encode(typecast(x(:)', 'uint8'));   % little-endian float32
end

function write_text(f, s)
fid = fopen(f, 'w', 'n', 'UTF-8'); fwrite(fid, s, 'char'); fclose(fid);
end

function sil = silhouette_xz(a, b, c, freeboard)
% Outline of the hull projected on the x-z plane: union of the projected panels, plus the
% parts above the water line (vertical extension of the waterline sections up to the freeboard).
warning('off', 'MATLAB:polyshape:repairedBySimplify');
warning('off', 'MATLAB:polyshape:boundary3Points');
P = polyshape();
tri = cell(size(a,1), 1);
for i = 1:size(a,1)
    xz = [a(i,[1 3]); b(i,[1 3]); c(i,[1 3])];
    if abs(det([xz(2,:)-xz(1,:); xz(3,:)-xz(1,:)])) > 1e-6, tri{i} = polyshape(xz(:,1), xz(:,2)); end
end
tri = tri(~cellfun(@isempty, tri));
P = union([tri{:}]);
% waterline sections: x extent of the hull in a thin strip just below z = 0
strip = intersect(P, polyshape([-500 500 500 -500], [-0.5 -0.5 0 0]));
R = regions(strip);
for r = 1:numel(R)
    [xl, ~] = boundingbox(R(r));
    P = union(P, polyshape([xl(1) xl(2) xl(2) xl(1)], [-0.5 -0.5 freeboard freeboard]));
end
P = simplify(P);
R = regions(P);
sil = cell(1, numel(R));
for r = 1:numel(R)
    v = round(R(r).Vertices, 2);
    sil{r} = v(~any(isnan(v), 2), :);
end
end
