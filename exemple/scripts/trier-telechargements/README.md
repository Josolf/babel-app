---
titre: Trier les téléchargements
resume: Range le dossier Téléchargements par type de fichier, en un double-clic.
etiquettes: [windows, powershell, fichiers]
etat: actif
source: { type: fichiers }
partage: partageable
ajoute_le: 2026-02-16
verifie_le: 2026-02-16
salle: buanderie
---

## Utilisation

Le script déplace les images, les documents et les archives dans trois dossiers. Il ne supprime rien et n'écrase aucun fichier du même nom.

```powershell
powershell -ExecutionPolicy Bypass -File .\trier-telechargements.ps1
```
