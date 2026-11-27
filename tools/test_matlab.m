function test_matlab()
% TEST_MATLAB  Checks of the corrected MATLAB path (matlab/) against the web tool.
%
% Usage, from the repository root (needs the .mat files, see matlab/woep_load.m):
%   matlab -batch "addpath tools; test_matlab"
%
% 1. Runs the four corrected scripts with invisible figures (they must run without errors).
% 2. Compares matlab/RAO_calc.m (coupled and 1-DOF) with the reference of the web solver
%    (tools/ref_solver.js, from tools/test_solver.m, itself checked against docs/js/hydro.js).
% 3. Checks the shared converter woep_load.m: the converted pressures, integrated over the
%    hull panels, must reproduce -B - i w A (radiation, per unit velocity, e^{+iwt}) and
%    the diffraction force F_D at the SAME frequency index.
% 4. Checks the numbers printed by exercise_dynamics.m against the reference.
% Report: tools/test_matlab_report.txt

root = fileparts(fileparts(mfilename('fullpath')));
mdir = fullfile(root, 'matlab');
rep = fullfile(root, 'tools', 'test_matlab_report.txt');
if exist(rep, 'file'), delete(rep); end
diary(rep); c1 = onCleanup(@() diary('off'));
addpath(mdir); c2 = onCleanup(@() rmpath(mdir));
set(0, 'DefaultFigureVisible', 'off');
fprintf('Corrected MATLAB path: checks (%s)\n\n', char(datetime('now', 'Format', 'yyyy-MM-dd HH:mm')));
pass = true;

%% 1. scripts run
old = cd(mdir); c3 = onCleanup(@() cd(old));
for s = {'exercise_dynamics', 'Frequency_Domain_Analysis', 'plot_HydrodynamicProperties', 'plot_RAO_pressure'}
    try
        evalc(['run_script(''' s{1} ''')']);
        fprintf('%-30s runs without errors\n', s{1});
    catch e
        fprintf('%-30s ERROR: %s\n', s{1}, e.message); pass = false;
    end
    close all
end

%% 2. RAO_calc vs web reference
txt = fileread(fullfile(root, 'tools', 'ref_solver.js'));
ref = jsondecode(txt(strfind(txt, '= {') + 2 : find(txt == ';', 1, 'last') - 1));
names = {'Semisub', 'Spar', 'Barge'}; keys = {'semisub', 'spar', 'barge'};
fprintf('\nRAO_calc.m vs web solver reference (591 periods; error relative to max |RAO_j|):\n');
for n = 1:3
    P = woep_load(names{n}); r = ref.(keys{n});
    warning('off', 'RAO_calc:range');
    R = RAO_calc(P.M, P.K, P.hydro, P.Bv, r.T(:)');
    E = zeros(2, 3);
    for q = 1:3
        j = [1 3 5]; j = j(q);
        Xr = (r.re(:, j) + 1i*r.im(:, j)).'; X1 = (r.re1(:, j) + 1i*r.im1(:, j)).';
        E(1, q) = max(abs(R.eta(j,:) - Xr)) / max(abs(Xr));
        E(2, q) = max(abs(R.eta1(j,:) - X1)) / max(abs(X1));
    end
    ok = all(E(:) < 1e-6); pass = pass && ok;
    fprintf('%-8s coupled surge/heave/pitch %.1e %.1e %.1e | 1-DOF %.1e %.1e %.1e  %s\n', names{n}, E(1,:), E(2,:), ternary(ok, 'pass', 'FAIL'));
end

%% 3. converter: pressure integration at the same frequency index
fprintf('\nwoep_load.m: converted pressures integrated over the panels (same frequency index):\n');
for n = 1:3
    P = woep_load(names{n}); H = P.hydro; X = H.Pressure.XYZ;
    a = X(1:4:end,:); b = X(2:4:end,:); cc = X(3:4:end,:);
    Av = 0.5*cross(b - a, cc - a, 2); cen = (a + b + cc)/3;
    if sum(cen(:,3).*Av(:,3)) < 0, Av = -Av; end            % normals into the fluid
    N6 = [Av, cross(cen, Av, 2)];                            % area-weighted generalised normals
    er = 0; ed = 0;
    for i = [1 13 25 38 50]
        w = H.w(i);
        f = -N6.' * H.Pressure.p_R(1:4:end, :, i);           % force per unit velocity
        Cm = -H.B(:,:,i) - 1i*w*H.A(:,:,i);                  % expected, e^{+iwt}
        er = max(er, max(max(abs(f([1 3 5],[1 3 5]) - Cm([1 3 5],[1 3 5])))) / max(max(abs(Cm([1 3 5],[1 3 5])))));
        Fd = -N6.' * H.Pressure.p_D(1:4:end, 1, i);
        ed = max(ed, max(abs(Fd([1 3 5]) - H.Fsc([1 3 5], 1, i))) / max(abs(H.Fsc([1 3 5], 1, i))));
    end
    ok = er < 1e-2 && ed < 1e-4; pass = pass && ok;
    fprintf('%-8s radiation vs -B - i w A: %.1e; diffraction vs F_D: %.1e  %s\n', names{n}, er, ed, ternary(ok, 'pass', 'FAIL'));
end
fprintf('(panel faceting limits the radiation agreement to ~3e-4; tolerance 1e-2)\n');

%% 4. exercise_dynamics.m numbers
S = run_script('exercise_dynamics');
r = ref.semisub; k30 = 1;                                     % ref.T(1) = 30 s
e1 = max(abs(S.RAO5(:).' - (r.re1(1:50, 5) + 1i*r.im1(1:50, 5)).')) / max(abs(r.re1(1:50,5) + 1i*r.im1(1:50,5)));
eT = abs(S.Tn / r.natural(5, 1) - 1); eT1 = abs(S.Tn1 / r.natural(5, 2) - 1);
e3 = abs(S.x - rad2deg(0.5*(r.re(k30, 5) + 1i*r.im(k30, 5)))) / abs(S.x);
ok = all([e1 eT eT1 e3] < 1e-6); pass = pass && ok;
fprintf('\nexercise_dynamics.m: RAO5 (E2) vs reference %.1e; Tn %.2f s (%.1e); Tn1 %.2f s (%.1e); Ex3 pitch at 30 s %.4f deg, %+.2f deg (%.1e)  %s\n', ...
    e1, S.Tn, eT, S.Tn1, eT1, abs(S.x), rad2deg(angle(S.x)), e3, ternary(ok, 'pass', 'FAIL'));
fprintf('\nOVERALL: %s\n', ternary(pass, 'ALL PASSED', 'FAILURES'));
end

function S = run_script(name)
% run a script in this function's workspace and return its variables
run(name);
v = who; S = struct();
for i = 1:numel(v), if ~strcmp(v{i}, 'name'), S.(v{i}) = eval(v{i}); end, end
end

function out = ternary(c, a, b)
if c, out = a; else, out = b; end
end
