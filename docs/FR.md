# QA Replay sur iPad

L’expérience étudie un défaut délibéré. Un coupon de 20 € appliqué deux fois à un panier de 120 € fait payer 80 € au lieu de 100 €. On restaure la boutique juste avant le second envoi et on compare le résultat avec un parcours complet.

## Lire la démonstration

Le 1er janvier 2027, [le test réel sur GitHub Actions](https://github.com/Bettymgt/virtax-qa-replay/actions/runs/53206734388) a réussi sur Virtax 0.1.24. Tu peux télécharger la [vidéo française de 64 secondes](live/QA-Replay-virtax-fr.mp4), la [version anglaise](live/QA-Replay-virtax-en.mp4) et le [rapport interactif](live/report.html) depuis le dépôt. Sur GitHub, ouvre le fichier puis utilise le bouton de téléchargement. Aucun serveur ne reste à maintenir pour consulter ces résultats.

Les cinq machines ont affiché les mêmes montants que l’API. A, B et D ont reproduit le défaut à 80 €. C et E ont conservé le bon total de 100 €. D et E ont repris la visite et le reçu de A après la première remise. Le [relevé technique](live/manifest.json) indique que les ressources portant l’étiquette de cette exécution ont été supprimées.

Le rapport HTML fonctionne hors ligne. Les cartes A, B et C permettent de comparer le défaut, sa reproduction et le correctif. Sous « Rejouer le dernier clic », passe de « Avant le clic » à « Après le clic » pour comparer D et E. Le tableau indique les machines, les disques et les visites. La visite de A est surlignée dans D et E. L’option « Essayer le bug » s’affiche si le lecteur autorise JavaScript. Les dimensions de tablette ont été testées en émulation Chromium. Safari sur iPad physique reste à vérifier.

## Choisir un environnement personnel

- **Sans serveur**, utilise `npm run demo:sdk` dans une copie de développement déjà équipée. `npm run deliver:sdk` crée les vidéos en anglais et en français et un dossier `review-SIMULATION`.
- **Avec un cluster Virtax personnel**, suis le [guide du laboratoire](LAB.md). La commande `npm run deliver:lab` effectue le test, la vérification et le montage. En cas de succès, les fichiers de revue se trouvent dans `artifacts/<id>/review-virtax/`.
- **Avec un dépôt GitHub personnel privé**, ouvre **Actions → Virtax QA Replay → Run workflow** sur la branche principale. Vérifie le quota gratuit avant tout lancement. Chaque essai consomme du temps de calcul. Sans l’option **live**, seul le diagnostic est effectué. Avec cette option, [le workflow](LAB.md#3-optional-disposable-github-ci-experiment) libère de l’espace sur une machine GitHub temporaire et y installe Virtax. Les capacités des futures machines peuvent varier. Les fichiers d’une nouvelle exécution restent disponibles une journée dans Actions.

Sur un serveur Linux ou une distribution WSL personnelle existante, `sh tools/host-check.sh` affiche uniquement les capacités de l’hôte. Le script ne modifie aucun réglage et ne crée aucune machine. **BLOCK** signale un obstacle. **CHECK** demande une vérification complémentaire. Le noyau, les en-têtes, DKMS, systemd, le disque et KVM doivent être compatibles.

Sur un PC personnel Windows déjà équipé, les commandes PowerShell suivantes permettent de lire les premières informations sans élévation de privilèges.

```powershell
wsl.exe --version
wsl.exe --list --verbose
Get-CimInstance Win32_Processor | Select-Object Name,Architecture,VirtualizationFirmwareEnabled,SecondLevelAddressTranslationExtensions
Get-CimInstance Win32_ComputerSystem | Select-Object HypervisorPresent,TotalPhysicalMemory
Get-Volume | Where-Object DriveLetter | Select-Object DriveLetter,SizeRemaining
```

Ne partage jamais le fichier de clé, les coordonnées du serveur, les journaux d’installation ou des traces privées. Le code se trouve dans le dossier du projet. Aucun jeton ni secret n’est nécessaire pour ouvrir les démonstrations hors ligne.
