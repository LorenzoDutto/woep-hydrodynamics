%% FREQUENCY DOMAIN SIMULATION (corrected version)
% RAO per unit wave AMPLITUDE (RAO = Xi/zeta_a), e^{+iwt}, head waves (beta = 0).
% Damping: radiation damping + linear term of the original model (hydro.lindrag).
P = woep_load("Semisub");
%P = woep_load("Barge");
%P = woep_load("Spar");
hydro = P.hydro;

Tfine = 3:0.05:30;                                 % s display grid (finer than the 50 computed periods)
RAO = RAO_calc(P.M, P.K, hydro, P.Bv, Tfine);      % coupled (eta) and 1-DOF (eta1)
RAOn = RAO_calc(P.M, P.K, hydro, P.Bv, hydro.T);   % at the 50 computed periods (markers)

dofs = [1 3 5]; names = ["Surge", "Heave", "Pitch"]; units = ["m/m", "m/m", "deg/m"]; sc = [1 1 180/pi];
figure();
tiledlayout(3,2)
for q = 1:3
    j = dofs(q);
    nexttile
    plot(RAO.T, sc(q)*abs(RAO.eta(j,:)), '-', RAOn.T, sc(q)*abs(RAOn.eta(j,:)), 'o', RAO.T, sc(q)*abs(RAO.eta1(j,:)), '--')
    title(names(q) + " RAO, " + P.name)
    xlabel("period (s)")
    ylabel(units(q))
    legend("coupled (E1)", "computed periods", "1-DOF (E2)")
    grid on
    nexttile
    plot(RAO.T, rad2deg(angle(RAO.eta(j,:))), '-', RAO.T, rad2deg(angle(RAO.eta1(j,:))), '--')
    title(names(q) + " phase relative to \zeta(t) at O")
    xlabel("period (s)")
    ylabel("deg")
    ylim([-180 180]); yticks(-180:90:180)
    grid on
end
