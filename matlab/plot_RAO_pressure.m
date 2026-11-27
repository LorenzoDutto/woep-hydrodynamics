%% Obtain RAO (corrected version: e^{+iwt}, per unit wave amplitude, damping = radiation + lindrag)
P = woep_load("Semisub");
%P = woep_load("Barge");
%P = woep_load("Spar");
hydro = P.hydro;

%% External wave definition
H = 10;  % m wave height
T = 20;  % s wave period (the pressure exists only at the computed periods: the nearest is used)
nh = 1;  % heading index: 1 = beta 0, head waves (the only case used in the course)
nw = interp1(hydro.T, 1:numel(hydro.T), T, "nearest");   % nearest computed period
RAO = RAO_calc(P.M, P.K, hydro, P.Bv, hydro.T(nw), nh);   % coupled RAO at that period
fprintf("Pressure shown at T = %.2f s (nearest computed period to %.2f s)\n", hydro.T(nw), T);

%% define animation (time as a fraction of the period)
discretisation = 15;
Nwaves = 4;
tau = linspace(0, Nwaves, discretisation*Nwaves);   % t/T

%% define which pressure plot
plotRadiation = 1;
plotIncident = 1;
plotDiffraction = 1;
plotHydrostatic = 0;

%% Plot animation
Pl = [plotRadiation, plotIncident, plotDiffraction, plotHydrostatic];
maxPressure = PlotPressure(hydro, RAO.eta(:,1), H, tau, nw, nh, Pl)
