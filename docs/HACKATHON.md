# Holiday Hackathon · dossier de préparation privé

[Événement et règlement](https://virtax.dev/hackathon/) · [Formulaire](https://virtax.dev/hackathon/submit/) · [Discord de l’organisateur](https://discord.gg/ka46ermEUB)

Clôture annoncée le 2 janvier 2027 à 23 h 59 CET. Vérifier les conditions et changements sur le site au moment du dépôt. Équipe de 1 à 4 personnes, 18 ans minimum, un seul groupe par personne. Vérifier aussi les restrictions relatives aux salariés et prestataires, à leur foyer et au paiement du prix. La page demande le canal #virtax-hackathon pour chaque membre et une étoile GitHub pour la vérification humaine. Rien de cela n’a été effectué ici.

## Brouillon anglais pour le champ “What you built”

QA Replay investigates a double-discount bug by comparing an entire checkout replay with a single retry from a saved cart. Its Virtax adapter captures a running Node store twice, before and after the first redemption. Independent copies of the frozen boot disks let Playwright compare faulty and guarded behavior through private tunnels. A receipt generated in the store’s memory links the resumed requests to the original transaction. The offline report combines API observations, browser screenshots and replay fingerprints.

Ce texte décrit la conception. Le compléter avec une exécution réelle sur Virtax et des mesures vérifiées avant toute utilisation. Ne pas présenter les résultats locaux comme des résultats de microVM.

## Plan de capture finale, 100 secondes

| Temps | Écran et faits à montrer |
|---|---|
| 0–12 s | Panier initial à 120 €, coupon de 20 €, total incorrect à 80 € au deuxième envoi |
| 12–32 s | Cluster de laboratoire réel, version, lancement en mode Virtax, P0 prêt puis P1 après la première remise |
| 32–52 s | Copies de disques et identifiants distincts des machines, preuve du reçu partagé entre A, D et E |
| 52–72 s | Rapport A/B/C et comparaison D/E avant-après. Montrer les montants réellement mesurés |
| 72–90 s | Vérification du manifeste local et des traces. Présenter les limites de la comparaison |
| 90–100 s | Vérifier le nettoyage des objets de ce run et montrer le nom du projet |

Masquer tout secret, toute donnée personnelle et les coordonnées de l’infrastructure. Un montage de 64 secondes est déjà fourni pour la démo locale. Le générateur peut produire un nouveau montage à partir d’un véritable dossier de preuves. Une capture directe du cluster permet d’étayer le fonctionnement sur Virtax.

## Conditions restantes

- Le SDK a passé les essais sur virtax/testing. Contrôler les capacités du serveur personnel. Exécuter un cycle complet sur Virtax et vérifier le nettoyage.
- Relire le code, la mention de Codex et les règles à jour. La confirmation d’usage de Codex vient du participant.
- Vérifier l’inscription et les obligations Discord et GitHub avec le participant.
- Après accord explicite du participant seulement, préparer un dépôt public contenant le README, les instructions et les nouveautés, puis un lien accessible vers une vidéo de trois minutes maximum. La démonstration hébergée est facultative.
- Confier la soumission à un membre de l’équipe autorisé. Le dernier envoi avant l’échéance compte.
