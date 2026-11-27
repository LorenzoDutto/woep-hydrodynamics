function maxP = PlotPressure(hydro, eta, H, tau, nw, nh, Pl)
% PlotPressure  Animation of the pressure on the hull (corrected version).
%
%   maxP = PlotPressure(hydro, eta, H, tau, nw, nh, Pl)
%
% Inputs:
%   hydro : CONVERTED hydro struct from woep_load (e^{+iwt}, pressure in the order of hydro.w)
%   eta   : coupled RAO at the frequency hydro.w(nw), 6 x 1 (per unit zeta_a, from RAO_calc)
%   H     : wave height (m); zeta_a = H/2
%   tau   : vector of times as fractions of the period, t/T (e.g. linspace(0, 4, 60))
%   nw    : index of the frequency in hydro.w
%   nh    : heading index (1 = beta 0, head waves)
%   Pl    : flags [radiation, incident, diffraction, hydrostatic], as in the original
%
% Pressures in Pa, e^{+iwt}: p(t) = Re{p_hat e^{i w t}}.
%   incident    : rho g zeta_a cosh(k(h+z))/cosh(kh) cos(w t - k x_beta), finite-depth k
%   diffraction : zeta_a * p_D (Nemoh, per unit zeta_a)
%   radiation   : sum_j p_R,j * (i w Xi_j), Xi = zeta_a * eta (Nemoh p_R per unit velocity)
%   hydrostatic : -rho g z at the moved point (optional, off by default: much larger)
% Normalisation of p_D and p_R checked by integrating them over the panels
% (tools/inspect_data.m: they reproduce A, B and F_D).

assert(isfield(hydro, 'convention') && strcmp(hydro.convention, 'e^{+iwt}'), 'use the data of woep_load');
rho = hydro.rho; g = hydro.g; h = hydro.h;
w = hydro.w(nw); T = 2*pi/w;
k = wavenumber(w, h, g);                     % finite depth: w^2 = g k tanh(k h)
za = H/2;
Xi = za * eta(:);                            % complex motion amplitudes
p_D = squeeze(hydro.Pressure.p_D(:, nh, nw));
p_R = squeeze(hydro.Pressure.p_R(:, :, nw));
X = hydro.Pressure.XYZ(:,1); Y = hydro.Pressure.XYZ(:,2); Z = hydro.Pressure.XYZ(:,3);
beta = hydro.beta(nh);
chi = X*cosd(beta) + Y*sind(beta);

pI = rho*g*za*cosh(k*(h + Z))/cosh(k*h) .* exp(-1i*k*chi);   % phasor of cos(w t - k chi)
pDif = za*p_D;
pRad = p_R * (1i*w*Xi);                                          % velocity phasor i w Xi
maxP = 0;
for a = 1:numel(tau)
    e = exp(1i*2*pi*tau(a));                                     % e^{i w t}, t = tau T
    pos = real(Xi*e);                                            % xi_j(t)
    % Exact rotation, used ONLY for drawing (the model is linear, small angles).
    RR = Rotmatrix(pos(4:6));
    XYZnew = (RR*hydro.Pressure.XYZ')' + pos(1:3)';
    P_H = -rho*g*XYZnew(:,3);
    PP = Pl(1)*real(pRad*e) + Pl(2)*real(pI*e) + Pl(3)*real(pDif*e) + Pl(4)*P_H;
    maxP = max(max(abs(PP)), maxP);
    scatter3(XYZnew(:,1), XYZnew(:,2), XYZnew(:,3), 30, PP, 'filled');
    hold on
    axis equal
    xlim([-80 80]); ylim([-80 80]); zlim([min(Z)*1.2 - 10, 25]);
    colormap(redblue());
    cb = colorbar; cb.Label.String = 'Pressure (Pa)';
    caxis([-maxP, maxP] + [0 1]);   % symmetric colour scale (caxis also works before R2022a)
    xw = (-70:70)*1.5;
    scatter3(xw*cosd(beta), xw*sind(beta), za*cos(2*pi*tau(a) - k*xw), 8, 'filled');   % free surface
    view(0, 0);
    title(sprintf('t/T = %.2f   (T = %.2f s, H = %.1f m)', mod(tau(a), 1), T, H));
    xlabel('x (m)'); zlabel('z (m)');
    drawnow; pause(0.01);
    hold off
end
end

function k = wavenumber(w, h, g)
k = max(w^2/g, w/sqrt(g*h));
for it = 1:100
    f = g*k*tanh(k*h) - w^2; df = g*tanh(k*h) + g*k*h*sech(k*h)^2;
    dk = f/df; k = k - dk;
    if abs(dk) < 1e-14*k, break, end
end
end

function Rm = Rotmatrix(r)
% 3D rotation matrix from the angles [rx, ry, rz] (rad), order X then Y then Z.
% Used only to draw the moved hull; at first order the order does not matter.
Rx = [1 0 0; 0 cos(r(1)) -sin(r(1)); 0 sin(r(1)) cos(r(1))];
Ry = [cos(r(2)) 0 sin(r(2)); 0 1 0; -sin(r(2)) 0 cos(r(2))];   % positive pitch: tower top to +x
Rz = [cos(r(3)) -sin(r(3)) 0; sin(r(3)) cos(r(3)) 0; 0 0 1];
Rm = Rz*Ry*Rx;
end

function c = redblue()
% Diverging blue-white-red colour map (colour-blind friendly), negative = blue.
a = [33 102 172; 103 169 207; 209 229 240; 247 247 247; 253 219 199; 239 138 98; 178 24 43]/255;
c = interp1(linspace(0, 1, 7), a, linspace(0, 1, 256));
end
