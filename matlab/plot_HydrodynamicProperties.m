%% plot hydrodynamic properties (corrected version)
% Head waves (beta = 0), excitation per unit wave AMPLITUDE, e^{+iwt}.
% B here is the RADIATION damping computed by Nemoh (the equation of motion adds the
% constant linear term P.Bv).
%P = woep_load("Semisub");
P = woep_load("Barge");
%P = woep_load("Spar");
hydro = P.hydro;
T = hydro.T;

tiledlayout(3,3)
nexttile
plot(T, squeeze(hydro.A(1,1,:)), '-o')
title("Surge added mass A_{11}")
xlabel("period (s)")
ylabel("Added mass (kg)")
grid on
nexttile
plot(T, squeeze(hydro.A(3,3,:)), '-o')
title("Heave added mass A_{33}")
xlabel("period (s)")
ylabel("Added mass (kg)")
grid on
nexttile
plot(T, squeeze(hydro.A(5,5,:)), '-o')
title("Pitch added mass A_{55}")
xlabel("period (s)")
ylabel("Added mass (kg m^2)")
grid on

nexttile
plot(T, squeeze(hydro.B(1,1,:)), '-o')
title("Surge radiation damping B_{11}")
xlabel("period (s)")
ylabel("Radiation damping (N/(m/s))")
grid on
nexttile
plot(T, squeeze(hydro.B(3,3,:)), '-o')
title("Heave radiation damping B_{33}")
xlabel("period (s)")
ylabel("Radiation damping (N/(m/s))")
grid on
nexttile
plot(T, squeeze(hydro.B(5,5,:)), '-o')
title("Pitch radiation damping B_{55}")
xlabel("period (s)")
ylabel("Radiation damping (N m/(rad/s))")
grid on

nexttile
plot(T, squeeze(hydro.ex_ma(1,1,:)), '-o')
title("Surge excitation |F_{exc,1}|")
xlabel("period (s)")
ylabel("Excitation force (N/m)")
grid on
nexttile
plot(T, squeeze(hydro.ex_ma(3,1,:)), '-o')
title("Heave excitation |F_{exc,3}|")
xlabel("period (s)")
ylabel("Excitation force (N/m)")
grid on
nexttile
plot(T, squeeze(hydro.ex_ma(5,1,:)), '-o')
hold on
plot(T, squeeze(hydro.fk_ma(5,1,:)), '-o')
plot(T, squeeze(hydro.sc_ma(5,1,:)), '-o')
legend("F_{exc} = F_{FK} + F_D", "Froude-Krylov F_{FK}", "diffraction F_D")
title("Pitch excitation |F_{exc,5}|")
xlabel("period (s)")
ylabel("Excitation moment (N m/m)")
grid on
