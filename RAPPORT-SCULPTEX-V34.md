# Sculptex V34 — reprise d'un journal de restauration laissé par la V32

Base : V33, dont tout est conservé : marqueur de restauration, retour arrière sécurisé, échec de publication signalé, isolation des caches, KaiserCrea Sync V1 et journées partielles.
Cache du service worker : `sculptex-v34`. Rien n'est déployé. Aucun import des anciennes mensurations Fitness.
Pas de changement graphique. La fenêtre de choix et l'alerte utilisent les styles existants (`dlgOpen`, alerte `warn` de l'écran Aujourd'hui).

## 1. Défaut V33
Le journal de la V32 contient `{old, ids}`, sans `op`. La V33 n'y trouvait pas de marqueur et considérait donc la transaction photos comme non validée. Elle rétablissait les anciennes données en gardant les nouvelles photos, puis supprimait le journal.

## 2. Correction : le journal V32 est traité avant d'être supprimé
La V32 écrivait les nouvelles données, puis remplaçait l'album en une seule transaction (vider puis écrire les photos de la sauvegarde), puis supprimait le journal. `ids` liste les photos de la sauvegarde. La V32 ne notait pas les identifiants de l'ancien album.

| Situation au démarrage de la V34 | Certitude | Décision |
|---|---|---|
| Le stockage contient encore exactement `old` | certain : rien n'a été écrit | journal supprimé, rien ne change |
| Sauvegarde sans photos (`ids` absent) | certain : l'album n'a jamais été touché | restauration gardée |
| Album ≠ `ids` | certain : la transaction n'a pas été validée, l'album est l'ancien | données d'avant rétablies (avec la même sécurité qu'en V33 si le stockage refuse) |
| Album = `ids` = aucune photo | certain : album vide dans les deux cas | restauration gardée |
| Album = `ids` (au moins une photo) | **indécidable** : soit la transaction a abouti, soit l'ancien album avait déjà ces identifiants, et le journal V32 ne permet pas de le savoir | **les deux états sont gardés, rien n'est publié, ton choix est demandé** |

Ce qui se passe dans le cas indécidable :
- Le stockage garde les données restaurées, le journal garde les données d'avant, et l'album n'est pas touché.
- La publication vers Fitness est bloquée, et une nouvelle restauration aussi.
- Une fenêtre « Restauration à terminer » s'ouvre au démarrage. Elle propose trois choix :
  - « Garder les données restaurées » ;
  - « Revenir aux données d'avant » ;
  - « Plus tard ».
- Sous chaque choix figurent la dernière pesée et le nombre de jours notés, pour reconnaître les données. Les photos actuelles sont gardées dans tous les cas.
- Tant que le choix n'est pas fait, une alerte reste sur l'écran Aujourd'hui avec un bouton « Choisir ». La question revient à chaque démarrage, et le journal n'est jamais supprimé sans décision.
- Si tu choisis « Revenir aux données d'avant » alors que le stockage est plein, ton choix est noté dans un journal V33 sans marqueur. On passe en récupération (message, nouvel essai automatique), et le démarrage suivant termine le retour arrière sans reposer la question.
- La publication reprend dès que le choix est appliqué.

Les journaux V33 et V34 (avec `op`) suivent toujours la règle du marqueur.

## 3. Tests réellement effectués (Chromium + Playwright, données fictives)
Fitness V74 réel est servi sous `/Fitness/`, et Sculptex sous `/sculptex/`, sur la même origine et dans le même profil, en `no-store`.

**Mise à jour V32 → V34 avec un journal V32** (`test_maj_journal_v32.py`) :
1. On restaure avec la vraie V32 livrée.
2. Sculptex est fermée soit avant la transaction photos, soit juste après sa validation (avant la suppression du journal).
3. Le service worker passe à la version cible depuis une page de la même origine, sans rouvrir la V32.
4. On rouvre Sculptex, et Fitness V74 reste ouvert pendant tout le scénario.

| Cas | V32 → V33 | V32 → V34 |
|---|---|---|
| avant validation, identifiants différents | conforme | certain : données d'avant + ancien album, journal supprimé, Fitness sur l'ancien état |
| après validation, identifiants différents | **anciennes données + nouvelles photos, journal supprimé** (défaut Codex reproduit) | indécidable : deux états gardés, choix demandé, rien publié. « Plus tard » puis redémarrage : toujours bloqué. « Garder » : nouvelles données + nouvelles photos, Fitness reçoit l'état restauré |
| avant validation, identifiants identiques | tranche sans demander | indécidable : choix demandé, rien publié. « Revenir aux données d'avant » avec stockage plein : récupération signalée, puis redémarrage (pas de nouvelle question), puis place libérée : données d'avant + anciennes images |
| après validation, identifiants identiques | **anciennes données + nouvelles photos, journal supprimé** | indécidable : choix demandé, rien publié, choix appliqué |
| **Total** | **18/27** | **38/38** |

**Non-régression V34** :

| Test | Résultat |
|---|---|
| `test_recette_fitness_v74.py` : les 3 scénarios de la V33 avec Fitness V74 | 42/42 |
| `test_caches_fitness_v74.py` : caches, portées, hors ligne avec Fitness V74 | 8/8 |
| `test_stockage.py` : stockage plein, restauration, validation, interruption | 32/32 |
| `test_isolation_sw_v34.py` : isolation, mise à jour v30→v34 (base photos v1→v2), hors ligne | 18/18 |
| `test_sync_v73.py` : synchro V1 | 32/32 |
| `test_restauration_revisions.py` | 3/3 |
| `test_journee_partielle.py` | 9/9 |

## 4. Limites et remarques
- Le cas indécidable vient du format du journal V32, qui ne notait pas l'ancien album. Aucune règle automatique ne peut trancher sans risque, d'où la question posée.
- Ce cas ne peut se produire que sur un appareil où la V32 a tourné. La V32 n'a jamais été publiée : le téléphone passera de la V30, qui n'a pas de journal, à la V34. Ce passage V30 → V34 est couvert par le test d'isolation, photos comprises.
- En usage normal, le service worker sert d'abord l'ancienne page depuis le cache. Une V32 installée traiterait donc souvent son propre journal avant que la V34 ne s'ouvre. Le test force le cas où c'est la nouvelle version qui l'ouvre, comme dans la recette Codex.
- L'arrêt de l'appli est simulé par la fermeture de la page, et le quota plein par une exception injectée.
- La recette Codex `tests/cross/recette.py` n'a pas été rejouée : elle demande tes fichiers réels de sauvegarde et de visites Fitness.

## 5. Recette téléphone après publication
1. Publier la V34, ouvrir Sculptex en ligne, laisser le service worker passer en `sculptex-v34`.
2. Ouvrir Fitness une fois en ligne.
3. Réglages → Synchronisation : « Fitness trouvée ».
4. Mode avion : les deux applis s'ouvrent.
5. Vérifier que les photos sont toujours là.
