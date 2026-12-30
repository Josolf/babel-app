# Range le dossier Téléchargements par type de fichier. Rien n'est supprimé ni écrasé.
$source = Join-Path $env:USERPROFILE 'Downloads'
$types = @{ Images = '.jpg', '.png', '.webp', '.gif'; Documents = '.pdf', '.docx', '.odt', '.txt'; Archives = '.zip', '.7z', '.rar' }
foreach ($nom in $types.Keys) {
    $dossier = Join-Path $source $nom
    Get-ChildItem -LiteralPath $source -File | Where-Object { $types[$nom] -contains $_.Extension.ToLower() } | ForEach-Object {
        New-Item -ItemType Directory -Force -Path $dossier | Out-Null
        $cible = Join-Path $dossier $_.Name
        if (-not (Test-Path -LiteralPath $cible)) { Move-Item -LiteralPath $_.FullName -Destination $cible }
    }
}
