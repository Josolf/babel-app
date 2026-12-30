import { Box, FolderOpen, Globe, GraduationCap, Images, ListChecks, NotebookPen, Package, Rows3, SlidersHorizontal, Terminal, Wrench, type LucideIcon } from 'lucide-react';
import type { Categorie } from '../../../noyau/types.ts';

const ICONES: Record<Categorie, LucideIcon> = { 'logiciels': Package, 'mes-outils': Wrench, 'modeles-3d': Box, 'configurations': SlidersHorizontal, 'scripts': Terminal, 'procedures': ListChecks, 'tutoriels': GraduationCap, 'sites': Globe, 'listes': Rows3, 'notes': NotebookPen, 'ressources': Images };

export function Icone({ de }: { de: Categorie }) { const I = ICONES[de] ?? FolderOpen; return <I aria-hidden="true" />; }
