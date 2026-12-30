// Support de routeur, exemple de Babel. Mesures en millimètres.
largeur = 128; profondeur = 92; hauteur = 30;
jeu = 1; e = 3;
l = largeur + 2 * jeu; p = profondeur + e; h = hauteur + 4;

translate([-18, 0, h]) cube([l + 36 + 2 * e, p, e]);          // face vissée sous le bureau
for (x = [0, l + e]) {
  translate([x, 0, 0]) cube([e, p, 8]);
  translate([x, 0, h - 6]) cube([e, p, 6]);
  for (k = [0 : 4]) translate([x, k * (p - 10) / 4, 8]) cube([e, 10, h - 14]);
}
translate([e, 0, 0]) cube([14, p, e]);                        // rebords qui portent l'appareil
translate([l + e - 14, 0, 0]) cube([14, p, e]);
translate([e, p - e, 0]) cube([l, e, 9]);                     // butée
