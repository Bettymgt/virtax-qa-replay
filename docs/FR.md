# QA Replay sur iPad et sur ordinateur personnel

## Consulter la démonstration

Le dossier privé livré contient deux vidéos de 64 secondes et le rapport dans `artifacts/f655309a32e/rapport.html`. Sur iPad, ouvrir d’abord la vidéo FR. Dans un navigateur, les cartes A, B et C montrent les captures et mesures de chaque branche. La zone P1 compare l’état avant et après le clic sur deux copies du panier. Le bouton « Essayer le bug » active une petite démonstration locale si le lecteur autorise JavaScript. Les aperçus PNG restent consultables sans script.

Le rapport compare une reproduction complète et une reprise juste avant le second envoi du coupon. Le reçu créé en mémoire lors de la première remise sert de témoin. Il doit être identique en A, D et E. Le test modifie volontairement la règle métier en C et E pour vérifier le correctif. Aucune IA ne corrige automatiquement la boutique.

La vidéo et le rapport utilisent une **simulation locale des points de reprise**. Les requêtes HTTP, les clics dans Chromium, les captures et les traces Playwright sont réels. L’iPad sert à consulter les résultats. Les sessions tactiles ont été testées en émulation Chromium. Safari sur iPad physique reste à vérifier.

## Le moment venu, sur le PC personnel

La première étape consiste uniquement à recueillir les capacités de la machine. Ne pas utiliser une distribution de travail. Ne pas installer WSL si la machine n’en dispose pas. Ne pas lancer l’installateur Virtax.

Dans PowerShell, sans droits administrateur, vérifier les distributions et les ressources Windows.

```powershell
wsl.exe --version
wsl.exe --list --verbose
Get-CimInstance Win32_Processor | Select-Object Name,Architecture,VirtualizationFirmwareEnabled,SecondLevelAddressTranslationExtensions
Get-CimInstance Win32_ComputerSystem | Select-Object HypervisorPresent,TotalPhysicalMemory
Get-Volume | Where-Object DriveLetter | Select-Object DriveLetter,SizeRemaining
```

Repérer le nom exact de la distribution WSL2 personnelle. Depuis PowerShell, dans le dossier du script téléchargé, remplacer Ubuntu par ce nom.

```powershell
wsl.exe --distribution Ubuntu --exec sh ./host-check.sh
```

Cette commande suppose que le dossier courant est accessible depuis WSL. Dans l’archive complète le fichier se trouve dans `tools/`. Une autre méthode est de lancer `sh tools/host-check.sh` depuis la racine du projet dans le terminal Linux personnel. Le script est lisible avant exécution. Il ne fait aucun appel réseau, ne crée aucune VM, n’utilise pas sudo et ne change aucun paramètre. Le lancement de WSL peut démarrer la distribution.

- **BLOCK** indique une incompatibilité détectée.
- **CHECK** indique un point restant à confirmer.
- **OK** concerne uniquement la ligne affichée.

Les données à partager sont les résultats techniques sans noms de compte, noms de machines, adresses, clés ou identifiants professionnels. Un noyau récent et la présence de KVM ne suffisent pas. L’option CONFIG_MAPPING_DIRTY_HELPERS est notamment nécessaire. Si WSL est incompatible, un hôte Linux personnel séparé peut rester une option. Ne modifier ni le BIOS ni le noyau pendant cet audit.

## Utilisation par un développeur

Dans un environnement déjà équipé, consulter le [README](../README.md) et les [contrôles du laboratoire](LAB.md). Le mode local ignore la configuration des clusters. Le mode `npm run demo:sdk` utilise le client officiel virtax 0.1.24 et le simulateur virtax/testing. Le simulateur gère les objets du cluster, tandis que le projet relie le tunnel à une boutique locale et copie son état à chaque capture. La démo fournie emploie ce deuxième mode. Le mode Virtax exige une confirmation de laboratoire personnel, une image identifiée par son empreinte et une connexion HTTPS de confiance. Il reste à tester.

Le paquet de preuves est privé. Il ne doit pas être publié en bloc. L’historique Git est conservé dans le fichier bundle livré séparément et dans le ZIP. Pour le restaurer plus tard sur une machine de développement personnelle déjà équipée de Git, utiliser `git clone QA-Replay.bundle qa-replay`. Cette copie n’est reliée à aucun dépôt GitHub.
