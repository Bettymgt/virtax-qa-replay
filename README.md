# Virtax QA Replay

Prototype privé du Virtax Holiday Hackathon, 28 décembre 2026.

**La démonstration fournie a tourné en mode local.** Les requêtes HTTP, les clics Chromium, les captures et les traces Playwright sont réels. Seul l’état du panier est copié en mémoire. Le parcours sur un cluster Virtax reste à valider avant toute candidature.

## Lire la démonstration sur tablette

Ouvrir `artifacts/2eea4960b06/rapport.html` dans un navigateur. Les trois cartes affichent le journal et la capture correspondante. Si JavaScript est autorisé, toucher **Essayer le bug**, **Appliquer HIVER20**, puis **Renvoyer le code**. Le calcul manuel réutilise la fonction de remise du serveur. Il ne relance ni Playwright ni une machine. Les fichiers `artifacts/820.png` et `artifacts/comparaison.png` montrent le résultat même dans un lecteur qui bloque les scripts. Le fichier HTML ne demande aucun accès réseau.

## Expérience

Une boutique de test reçoit un panier synthétique à 120 €. Une requête API applique un coupon de 20 €, puis un utilisateur le saisit une seconde fois dans Chromium. La règle métier exige que le second envoi laisse le total à 100 €.

| Exécution | Variante | Premier envoi | Second envoi | GET final | Écran |
|---|---|---:|---:|---:|---:|
| A | Erreur volontaire | 100 € | 80 € | 80 € | 80 € |
| B | Même scénario depuis P0 | 100 € | 80 € | 80 € | 80 € |
| C | Vérification de l’utilisation antérieure du code | 100 € | 100 € | 100 € | 100 € |

Chaque branche utilise un nouveau serveur ou une nouvelle VM et un contexte Chromium vierge. Le point P0 est préparé avant tout envoi du coupon. La variante C active le correctif de démonstration par `POST /patch` après restauration. Les chemins de préparation et de correction sont propres à ce laboratoire local.

L’empreinte SHA-256 compare sept observations ordonnées, exprimées en centimes ou en nombre d’utilisations. Elle ignore les identifiants, les temps de réponse et les pixels. Elle établit l’égalité de ces mesures sans garantir l’identité de l’état complet des machines. Les trois branches s’exécutent en série. Un bilan validé exige le défaut attendu en A, une empreinte identique en B et le résultat corrigé en C.

## Relancer en local dans un environnement déjà équipé

Prérequis utilisés pendant le développement — Node.js 24.22.3, Playwright 1.62.1 et Chromium 156.0.8078.79. Node exécute les fichiers TypeScript directement en retirant les annotations. La vérification statique par le compilateur TypeScript reste à effectuer. Le projet cherche Chromium dans `QA_CHROMIUM`, puis dans `/usr/bin/chromium`, puis via Playwright. Les dépendances et le navigateur ne sont pas inclus dans l’archive.

```sh
node --test test/*.test.ts
node src/run.ts
```

Le mode par défaut fonctionne sur la boucle locale et ne consulte aucun identifiant Virtax. Le répertoire `artifacts/<id>/` contient le rapport HTML, le manifeste JSON avec versions et empreintes des fichiers, trois captures PNG et trois traces ZIP Playwright. Une divergence ou une erreur d’infrastructure donne un code de sortie non nul. Les traces restent privées. La démo n’utilise aucune donnée professionnelle.

## Adaptateur Virtax expérimental

La commande distincte `node src/run.ts --virtax` est réservée à une phase ultérieure, sur un laboratoire personnel autorisé et déjà provisionné. Elle crée et supprime des ressources. Le SDK TypeScript `virtax` 0.1.24 doit alors être disponible. Le mode refuse de démarrer sans les paramètres suivants.

- `QA_LAB=personal` demande explicitement le mode laboratoire.
- `VIRTAX_API` désigne le point d’accès HTTPS du laboratoire.
- `VIRTAX_API_KEY` est fournie au processus local uniquement. Ne jamais la copier dans le dépôt, le rapport ou le navigateur.
- `QA_IMAGE` identifie une image Node officielle compatible, de la forme `docker.io/library/node@sha256:<64 caractères hexadécimaux>`, avec Node dans `/usr/local/bin/node`.

Le scénario crée un disque OCI, démarre la boutique puis charge le panier via un tunnel SDK. Il capture un point, attend sa disponibilité et supprime la machine source. Chaque branche copie le disque de démarrage figé, reprend le même point via `image.point` et ouvre un tunnel privé vers le port 8080 de la VM. Aucun port public n’est alloué. Une fois les mesures enregistrées, les machines et disques temporaires sont supprimés puis le point P0 est libéré. Ce prototype rejoue le scénario dans une même session, il ne conserve pas de VM pour le lendemain.

Après une interruption brutale ou une réponse réseau ambiguë, vérifier dans le laboratoire les ressources portant le label `replay` égal à l’identifiant affiché. La libération automatique couvre les identifiants reçus avant une exception. Elle ne garantit pas la récupération des créations sans réponse. Vérifier également l’espace libre après exécution.

## Ce qui a été réalisé et contrôlé

L’orchestrateur, la boutique synthétique, la comparaison, les tests, le rapport tactile et l’adaptateur ont été développés avec l’assistance de Codex pendant cette édition. Neuf tests locaux passent, dont les tests du relais TCP avec un double du client Virtax, les échecs de capture et de clonage, et les parcours tactiles émulés sous Chromium. Le SDK réel, KVM, les snapshots de VM et Safari sur iPad physique restent à valider. Aucun serveur n’a été loué ni provisionné.

Références — [règlement](https://virtax.dev/hackathon/), [points](https://docs.virtax.dev/concepts/points), [SDK](https://docs.virtax.dev/reference/typescript-sdk), [sources v0.1.24](https://github.com/boxd-sh/virtax/tree/v0.1.24/sdk/typescript), [installation sur un serveur](https://docs.virtax.dev/setup/install/one-server).
