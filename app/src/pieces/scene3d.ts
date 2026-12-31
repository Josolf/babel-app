// Chargé seulement quand on ouvre un modèle : c'est le plus gros morceau de l'app.
import { t } from '../../../noyau/textes.ts';
import { AmbientLight, Box3, Color, DirectionalLight, GridHelper, Group, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Vector3, WebGLRenderer, type BufferGeometry, type Object3D } from 'three';
import { Souci } from '../coeur/pont.ts';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';

export interface Vue3D { taille: [number, number, number]; triangles: number; recentrer: () => void; tourner: (x: number, y: number) => void; zoomer: (k: number) => void; fermer: () => void }

function lire(nom: string, octets: ArrayBuffer): Object3D {
  if (/\.stl$/i.test(nom)) return new Mesh(new STLLoader().parse(octets));
  return new ThreeMFLoader().parse(octets);
}

export function montrer(toile: HTMLCanvasElement, nom: string, octets: ArrayBuffer): Vue3D {
  const objet = lire(nom, octets), matiere = new MeshStandardMaterial({ color: 0xf0a04b, roughness: 0.72, metalness: 0.02 });
  let triangles = 0;
  objet.traverse((n) => {
    if (!(n instanceof Mesh)) return;
    const g = n.geometry as BufferGeometry;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    triangles += (g.index?.count ?? g.getAttribute('position').count) / 3;
    n.material = matiere;
  });
  if (!triangles) throw new Souci('autre', t.visualiseur.fichierNeContientAucuneForme);
  const boite = new Box3().setFromObject(objet), dim = boite.getSize(new Vector3()), c = boite.getCenter(new Vector3());
  objet.position.sub(new Vector3(c.x, c.y, boite.min.z));
  // Les fichiers d'impression ont le haut en Z, la scène l'a en Y.
  const plateau = new Group(); plateau.add(objet); plateau.rotation.x = -Math.PI / 2;

  const scene = new Scene(); scene.background = new Color(0x15162b); scene.add(plateau);
  const grand = Math.max(dim.x, dim.y, dim.z), pas = 10, cotes = Math.ceil((Math.max(dim.x, dim.y) * 1.8) / pas) * pas;
  scene.add(new GridHelper(cotes, Math.min(cotes / pas, 100), 0x565b95, 0x2c2f57));
  scene.add(new AmbientLight(0xffffff, 0.35), new HemisphereLight(0xdfe4ff, 0x2a2540, 1.5));
  const soleil = new DirectionalLight(0xffffff, 2.2); scene.add(soleil);

  const camera = new PerspectiveCamera(38, 1, grand / 200, grand * 60);
  const rendu = new WebGLRenderer({ canvas: toile, antialias: true });
  rendu.setPixelRatio(Math.min(devicePixelRatio, 2));
  const mains = new OrbitControls(camera, toile);
  mains.maxDistance = grand * 12; mains.minDistance = grand / 20;
  // Rien ne tourne en boucle : une image est calculée seulement quand quelque chose bouge.
  let prevu = 0;
  const dessiner = () => { prevu ||= requestAnimationFrame(() => { prevu = 0; soleil.position.copy(camera.position).add(new Vector3(grand, grand * 1.5, 0)); rendu.render(scene, camera); }); };
  mains.addEventListener('change', dessiner);
  const recentrer = () => {
    const rayon = Math.hypot(dim.x, dim.y, dim.z) / 2, angle = Math.min(camera.fov, 2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) * (180 / Math.PI));
    mains.target.set(0, dim.z / 2, 0);
    camera.position.set(0.62, 0.52, 0.86).normalize().multiplyScalar((rayon / Math.sin((angle * Math.PI) / 360)) * 1.02).add(mains.target);
    mains.update(); dessiner();
  };
  const cadre = new ResizeObserver(() => {
    const { clientWidth: l, clientHeight: h } = toile.parentElement!;
    if (!l || !h) return;
    rendu.setSize(l, h, false); camera.aspect = l / h; camera.updateProjectionMatrix(); dessiner();
  });
  const { clientWidth: l, clientHeight: h } = toile.parentElement!;
  camera.aspect = l / Math.max(h, 1); recentrer(); cadre.observe(toile.parentElement!);
  const deplacer = (f: (v: Vector3) => void) => { const v = camera.position.clone().sub(mains.target); f(v); camera.position.copy(v.add(mains.target)); mains.update(); dessiner(); };
  return {
    taille: [dim.x, dim.y, dim.z], triangles, recentrer,
    tourner: (x, y) => deplacer((v) => {
      const r = v.length(), haut = Math.min(Math.max(Math.acos(v.y / r) + y, 0.02), Math.PI - 0.02), tour = Math.atan2(v.x, v.z) + x;
      v.set(r * Math.sin(haut) * Math.sin(tour), r * Math.cos(haut), r * Math.sin(haut) * Math.cos(tour));
    }),
    zoomer: (k) => deplacer((v) => { v.multiplyScalar(k).clampLength(mains.minDistance, mains.maxDistance); }),
    fermer: () => { cadre.disconnect(); cancelAnimationFrame(prevu); mains.dispose(); plateau.traverse((n) => { if (n instanceof Mesh) n.geometry.dispose(); }); matiere.dispose(); rendu.dispose(); rendu.forceContextLoss(); },
  };
}
