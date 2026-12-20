# Sculptex V32 — rapport de corrections et de tests

Base : V31. Rien n'est déployé. Aucun changement graphique. Aucun import des anciennes mensurations Fitness.
Cache du service worker : `sculptex-v32`.

## 1. Défaut corrigé : publication d'une saisie non enregistrée

**Cause (V31)** : `save()` appelait `kcSoon()` même quand l'écriture de `sculptex-v1` échouait ; la synchro publiait alors l'état en mémoire.

**Correction** :
- Un indicateur `DIRTY` signale que la mémoire contient des changements que le stockage a refusés. Tant qu'il est actif, rien n'est publié (ni automatiquement, ni par « Synchroniser maintenant »).
- `kcSync()` enregistre d'abord les révisions dans `sculptex-v1`, et ne publie dans `kc-sync:sculptex` qu'après ce succès. Si l'enregistrement échoue, les révisions reviennent à leur valeur précédente et rien n'est publié.
- Reprise : au retour dans l'appli, à la saisie suivante ou au prochain « Synchroniser », l'appli retente l'enregistrement. Dès qu'il réussit, l'état enregistré est publié, et seulement alors.
- Les révisions ne reculent jamais ; elles n'avancent que pour un état réellement enregistré.
- Un message s'affiche : « Enregistrement impossible : espace insuffisant ». La fiche Synchronisation indique « publication suspendue ».

## 2. Défaut corrigé : risque de perte des photos à la restauration

**Cause (V31)** : l'import vidait l'album, puis écrivait les photos une à une, sans transaction commune.

**Correction** :
1. **Validation complète avant toute écriture** : structure du fichier, tableaux obligatoires, photos (id texte unique, date AAAA-MM-JJ, image `data:image/`), construction du nouvel état en mémoire. Fichier refusé = rien n'est touché.
2. **Journal de retour arrière** (`sculptex-restore-journal`) : copie de l'ancien état écrite avant tout changement. S'il n'y a pas la place de l'écrire, la restauration est refusée et rien n'est modifié.
3. **Une seule transaction IndexedDB** (`DB.replaceAll`) : effacement + ajouts ensemble. Si une écriture échoue, tout est annulé et l'ancien album reste intact.
4. **Retour arrière** : si l'écriture des données ou des photos échoue, les anciennes données et l'ancien album sont rétablis.
5. **Interruption en plein milieu (appli fermée)** : au démarrage suivant, `recoverRestore()` lit le journal. Si les photos ont été écrites, la restauration est validée ; sinon, les anciennes données sont rétablies.
6. La synchro est suspendue pendant la restauration.
7. Les révisions de synchro ne reculent jamais à la restauration (correction V31 conservée).

## 3. Tests réellement effectués (Chromium + Playwright, données fictives)

| Test | V31 | V32 |
|---|---|---|
| `test_stockage_v32.py` (stockage plein, restauration échouée, validation, interruption) | échoue (18 contrôles en échec, le script s'arrête à l'interruption) | **32/32** |
| `test_isolation_sw_v32.py` (isolation Sculptex/Fitness, mise à jour, hors ligne) | — | **18/18** |
| `test_sync_v73.py` (synchro Fitness V73) | 32/32 | **32/32** |
| `test_restauration_revisions.py` | 3/3 | **3/3** |
| `test_journee_partielle.py` (journées complètes / partielles) | 7/9 (les 2 journées partielles passent en `logged:true`) | **9/9** |

Scénarios du test de stockage :
- Stockage plein : la saisie n'est pas publiée, et « Synchroniser maintenant » ne publie pas non plus.
- Redémarrage sans libérer le quota : la saisie est absente de Sculptex **et** de ce que Fitness reçoit.
- Reprise après libération du quota : la saisie est enregistrée puis publiée. La publication est identique à l'enregistrement, et aucune révision n'a reculé.
- Restauration avec une photo en échec (exception pendant la transaction) : anciennes photos et données intactes, y compris après redémarrage.
- Restauration avec transaction annulée après coup : anciennes photos et données intactes, y compris après redémarrage.
- Restauration avec stockage plein pour les données : rien n'est modifié.
- Fichiers invalides (photo sans id, photo non-image, photos pas un tableau, id en double, pesées absentes, fichier illisible) : refusés, rien n'est modifié.
- Restauration réussie : photos et données remplacées, toujours là après redémarrage.
- Interruption en plein milieu : retour arrière complet avant les photos ; validation après les photos.

Note sur le test d'isolation : le contrôle « Sculptex n'intercepte pas les ressources Fitness » utilise maintenant `cache:'no-store'`. Sans cela, le cache HTTP du navigateur de test pouvait répondre hors ligne et simuler une interception. Le service worker n'a pas changé (seul le nom du cache passe à v32).

## 4. Limites connues
- Le quota plein est simulé (exception `QuotaExceededError` injectée). Je n'ai pas rempli réellement le stockage d'un téléphone.
- Fitness réel non testé ici (la recette croisée avec V74 est la tienne).
- Fenêtre résiduelle : si l'appli est tuée pile entre la fin de la transaction photos et la suppression du journal (quelques millisecondes), le démarrage suivant valide la restauration. Elle n'est pas annulée.

## 5. Journées complètes et partielles (validé par Thierry, codé)
**Avant (V31)** : toute journée passée avec au moins un aliment était publiée `logged:true`, même avec un seul repas.

**Règle V32**, sans aucune modification d'interface ni du protocole V1 :
- Une journée passée est **complète** (`logged:true`) si ses kcal atteignent **au moins 60 % de l'objectif de ce jour-là**, lu dans l'historique des objectifs (`tgtOn(d)`).
- Avant le début de l'historique (16/12/2026), l'objectif du jour est inconnu. On applique alors le seuil de **1000 kcal**, déjà utilisé par le calcul de l'entretien.
- Une journée partielle est publiée `logged:false`. Ses kcal et protéines sont quand même envoyées, et ses objectifs historiques (`target_kcal`, `target_protein_g`, `ecart`) restent inchangés. Ils valent `null` avant le 16/12.
- Le jour en cours n'est jamais complet (inchangé).
- Fonction : `kcDayFull(d, kcal, objectif)`, utilisée uniquement par la synchro. Le calcul de l'entretien n'est pas modifié.

**Limite** : un jour de jeûne volontaire, ou un seul gros repas sous 60 %, sera classé partiel. On pourra ajouter une correction manuelle plus tard si besoin, avec ton accord, car c'est un ajout d'interface.

## 6. Recette téléphone après publication
1. Ouvrir Sculptex en ligne, laisser le service worker passer en v32.
2. Réglages → Synchronisation : « Fitness trouvée ».
3. Ouvrir Fitness une fois en ligne pour reconstruire son cache si besoin.
4. Mode avion : les deux applis s'ouvrent.
