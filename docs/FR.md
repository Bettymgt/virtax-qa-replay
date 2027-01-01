# QA Replay sur iPad

L’expérience étudie un défaut délibéré. Un coupon de 20 € appliqué deux fois à un panier de 120 € fait payer 80 € au lieu de 100 €. On restaure la boutique juste avant le second envoi et on compare le résultat avec un parcours complet.

## Lire la démonstration

La vidéo française dure 64 secondes. Le bandeau indique le mode utilisé. Si tu lis « VM simulée », les clics dans Chromium, les appels HTTP et le SDK sont réels. Les machines et leurs points de reprise sont simulés par `virtax/testing`. Cette vidéo sert à la revue du projet. Il reste à démontrer le fonctionnement sur de vraies machines Virtax.

Le rapport HTML fonctionne hors ligne. Les cartes A, B et C permettent de comparer le défaut, sa reproduction et le correctif. Sous « Rejouer le dernier clic », passe de « Avant le clic » à « Après le clic » pour comparer D et E. Le tableau indique les machines, les disques et les visites. La visite de A est surlignée dans D et E. L’option « Essayer le bug » s’affiche si le lecteur autorise JavaScript. Les dimensions de tablette ont été testées en émulation Chromium. Safari sur iPad physique reste à vérifier.

## Choisir un environnement personnel

- **Sans serveur**, utilise `npm run demo:sdk` dans une copie de développement déjà équipée. `npm run deliver:sdk` crée les vidéos en anglais et en français et un dossier `review-SIMULATION`.
- **Avec un cluster Virtax personnel**, suis le [guide du laboratoire](LAB.md). La commande `npm run deliver:lab` effectue le test, la vérification et le montage. En cas de succès, les fichiers de revue se trouvent dans `artifacts/<id>/review-virtax/`.
- **Avec un dépôt GitHub personnel privé**, un [fichier pour GitHub Actions](LAB.md#3-optional-disposable-github-ci-experiment) peut être généré depuis les sources. Vérifie le quota gratuit avant tout lancement. Le diagnostic utilise quelques minutes de calcul. L’option de test réel installe Virtax sur la machine temporaire. Elle est désactivée par défaut. L’accès à KVM et l’espace disponible restent à confirmer.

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
