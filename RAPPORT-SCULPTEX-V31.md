# Sculptex v31 — Rapport de corrections et de recette

Base : Sculptex v30 publiée sur GitHub (vérifiée identique à la livraison v30). Cache `sculptex-v31`.
Aucun déploiement GitHub effectué. Identité graphique inchangée.

## 1. Corrections

### Service worker (`sw.js`) — isolation avec Fitness
Défaut confirmé : à l'activation, la v30 supprimait **tous** les caches de l'origine sauf le sien, donc aussi ceux de Fitness (reproduit en test).

- Suppression limitée aux anciens caches dont le nom commence par `sculptex-`. Les caches Fitness ne sont jamais lus, modifiés ni supprimés.
- Suppression faite seulement après vérification que le nouveau cache contient `index.html`.
- Installation : `index.html` et `manifest.json` sont indispensables (téléchargés sans cache HTTP, `index.html` doit être du HTML). En cas d'échec, la nouvelle version est abandonnée et l'ancienne reste active : le hors connexion n'est jamais cassé. Icônes facultatives.
- Interception limitée à la portée du service worker (`/sculptex/`). Aucune requête vers `/fitness/` ou ailleurs n'est interceptée.
- Recherche limitée aux caches `sculptex-` (version courante, puis anciennes versions Sculptex en secours).
- Mise en cache uniquement des réponses `ok`, de même origine (`basic`), et pour la navigation uniquement si la réponse est du HTML.

### Restauration d'une sauvegarde (`index.html`)
Défaut trouvé pendant l'audit : après restauration d'une sauvegarde plus ancienne, les numéros de révision de synchronisation repartaient en arrière (rev 4 → 1 en test), et les enregistrements absents de la sauvegarde disparaissaient sans tombstone. Fitness aurait alors ignoré les données restaurées.
- Les révisions déjà publiées sont conservées à la restauration : elles ne reculent jamais, et les enregistrements absents de la sauvegarde sont publiés en suppression.

### En attente validée par Thierry
- Suppression de la case « % de gras (balance) » dans « Nouvelle mesure ». Les anciennes valeurs restent enregistrées.

### Conservé de la v30
Toutes les corrections de synchronisation V73 (départage sur l'instant UTC réel, suppression prioritaire à égalité, validation renforcée, objectifs nutritionnels à null avant l'historique, journée en cours `logged:false`, republication à la reprise).

## 2. Isolation Fitness / Sculptex vérifiée
| Élément | Sculptex | Statut |
|---|---|---|
| Caches | `sculptex-vNN` uniquement | corrigé |
| Service worker | portée `/sculptex/`, `manifest.json` scope `./` | conforme |
| localStorage | `sculptex-v1`, `kc-sync:sculptex`, `kc-sync-in:sculptex`, `kc-sync-device:sculptex` ; lecture seule de `kc-sync:fitness` | conforme |
| sessionStorage | `sculptex-tab` | conforme |
| IndexedDB | base `sculptex` (photos) | conforme |
| `localStorage.clear()` / suppression globale | absent | conforme |
| Restauration de sauvegarde | ne touche que les données Sculptex | conforme (+ révisions corrigées) |

## 3. Tests réellement exécutés (Chromium headless, serveur local, même origine `/sculptex/` + `/fitness/`, données fictives)
Fitness simulé : page + service worker propre au cache `fitness-v73`.

**Isolation et service worker — 18/18**
- v30 : défaut reproduit (cache Fitness supprimé).
- v31 installée avec Fitness présent : cache Fitness intact, contenu inchangé.
- Cache Sculptex limité aux ressources `/sculptex/`, portée `/sculptex/`.
- Mise à jour réelle v30 → v31 avec les deux applis : ancien cache Sculptex supprimé, Fitness conservé.
- Données conservées après mise à jour : pesées, mensurations, boîte de synchro, photo IndexedDB, clés Fitness du localStorage.
- Hors ligne : Sculptex s'ouvre, Fitness s'ouvre depuis son cache, Sculptex n'intercepte pas `/fitness/app.js`.
- Mise à jour défectueuse (index.html absent) : refusée, v31 et Fitness conservés, hors ligne intact.
- Fitness installé après Sculptex : cache Sculptex intact.
- Aucune erreur JavaScript.

**Synchronisation V73 (non-régression) — 32/32**
Validation, conflits, tombstones, nutrition, calendrier 1er janvier 2027, reprise, hors ligne.

**Restauration — 3/3** (la v30 échoue)
Révision supérieure à la dernière publiée, données restaurées publiées, tombstones pour les enregistrements absents.

Scripts : dossier `tests/` (Python + Playwright). Ils supposent un serveur local et des chemins de travail propres à cette recette ; ils servent de référence, pas d'outil prêt à l'emploi.

## 4. Limites
- Fitness réel non testé : simulé. Recette conjointe à faire sur le téléphone.
- Une version de Sculptex antérieure à la v31 qui s'est déjà activée sur le téléphone a pu effacer les caches Fitness à ce moment-là. Après publication de la v31, ouvrir Fitness une fois avec du réseau pour qu'il reconstitue son cache.
- Deux fenêtres Sculptex ouvertes en même temps : la dernière qui enregistre gagne (non testé).
- Une journée passée avec au moins un aliment est considérée comme saisie (`logged:true`).

## 5. Recette sur le téléphone
1. Publier Sculptex v31 (tous les fichiers du ZIP sauf `tests/` et ce rapport, facultatifs).
2. Ouvrir Sculptex en ligne, fermer, rouvrir : la case « % de gras » a disparu = v31 active.
3. Ouvrir Fitness en ligne une fois.
4. Mode avion : ouvrir Sculptex puis Fitness, les deux doivent s'ouvrir.
5. Synchro : noter un repas dans Sculptex, ouvrir Fitness, revenir dans Sculptex > Réglages > Synchronisation : « Fitness trouvée ».
