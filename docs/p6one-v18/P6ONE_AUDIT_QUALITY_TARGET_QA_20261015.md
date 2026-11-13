# Quality Target — reprise effective du 15 octobre 2026

État : **IN_PROGRESS, aucun freeze**. Aucun replay NOVA, aucune extraction source répétée, aucune reconfiguration QA. `REMOTE_MUTATION=NONE`. Aucun secret JWT/service_role lu/utilisé, aucun jeton signé. Aucun rôle/grant/membership/ACL/politique RLS modifié. Les tests SQL utilisent des claims de principaux QA existants dans des transactions intégralement annulées ; ils ne constituent pas une authentification navigateur.

## Corrections de cette reprise

- Une réévaluation Non→Partiel ou Non/Partiel→NA est désormais gouvernée comme Non/Partiel→Oui : APPROVE existant, preuve, traitement et efficacité requise vérifiés. Aucune suppression d’écart par exclusion tardive silencieuse.
- États de question gouvernés, signatures serveur des évaluations et validations de thème. Les signatures de thème sont invalidées si une réponse évolue ; une nouvelle action liée invalide une signature de question. L’audit global exige les thèmes validés et conserve ses blocages critiques.
- Historique affiche réponse initiale, score, auteur Auth, date, preuve, constat et commentaire. Une validation d’évaluation ne signifie pas conformité.
- NC→Audit/Question : lien retour réel. Actions directes Audit et actions issues des NC liées alimentent le même calcul, sans doublonner le décompte global. Une NC liée à plusieurs questions compte une seule fois par thème/global.
- Réponse Partiel vaut explicitement 0,5 dans le score agrégé ; sa conformité de question est « Partiellement conforme ». Les seuils 80/65 classent thèmes/audit, pas une réponse isolée.
- Synthèse globale détaillée, états question et conformité séparés, badges sémantiques, NA neutre, palette/axes/grille/tooltip des graphiques partagés.
- Contexte URL projet/audit/thème/question conservé. Suppression d’un démontage du formulaire pendant la navigation de contexte.
- Défaut transverse constaté en Chrome : un portail parent inséré après son enfant recouvrait le formulaire imbriqué. Correctif dans `GoldenDrawer`, profondeur sémantique commune et focus/Escape sur le drawer le plus profond. Vérification DOM réelle : enfant profondeur2/z502, parent profondeur1/z501 ; screenshot réel du formulaire de premier plan. Deux tests spécifiques PASS.
- Métadonnées Audit complétées : objet, périmètre, auditeur distinct du responsable, ressources auditées gouvernées, contexte externe. Raccordement CREATE/UPDATE fait ; recette de ces nouveaux champs encore à terminer.
- Refus Qualité existant préservé : Inès WRITE sans APPROVE ne peut pas déclarer efficacité Efficace/Inefficace. Formulaire et message serveur maintenant explicites. Aucun droit ajouté.
- Migration de correction RH rendue compatible avec le rejeu d’une définition déjà corrigée, sans supposer la présence d’une colonne inexistante.

## Preuves navigateur nouvelles

Audit conservé **AUD-2026-0001** `1140cded-ad3c-4ecc-b6bb-af79360a5723`, projet NOVA `7414c12d-a00e-4450-821f-7f09455b868e`.

- Quatre réponses seulement, pas 175 réponses artificielles : Q001 Oui (traçabilité, pas conformité E1), Q015 Partiel (brut évalué, résiduel non évalué), Q020 Non en cours de réévaluation, Q114 NA justifiée. Audit incomplet,171questions restantes.
- Q015 `1bf47d08-0c7d-4a8b-a463-968d47d93b13` créée via Chrome, preuve sélectionnée depuis le risque R1 canonique ; responsable Sophie, sous réserve.
- NC **NC-2026-0002** `f7cf0292-d2af-4cba-9cee-c0f97e7e5496`, créée par Inès via la question, lien automatiquement enregistré, Q020 révision2 et historique1 confirmés en DB. Fixture documentaire explicitement synthétique, mineure, ouverte. Ne pas la confondre avec NC-2026-0001 et sa 8D déjà acquise.
- **ACT-2026-0011** `db6bcf98-21ca-4fd4-973b-347353a2c9dd` : Open→Done par Inès, preuve QA, efficacité pending. Q020 reste Non/À réévaluer. Sophie connectée par son flux login normal a enregistré Inefficace, puis un retest QA explicitement simulé et une efficacité Effective ; action Closed avec validation Sophie confirmée en DB.
- **ACT-2026-0012** `971ebd84-a3ba-431e-b845-e487f1caab27` créée depuis NC2, même master Action. Open→Done, preuve/efficacité QA par Sophie, puis Closed via Chrome. Le calcul affiche ensuite 0action ouverte du thème, mais ACT9 reste critique ouverte dans la synthèse globale ; NC2 reste ouverte.
- Tentative prématurée Oui sous Sophie refusée avec message traitement/efficacité non vérifiés. Annulation avec confirmation de perte de saisie prouvée. Réponse persistée non améliorée par cette tentative.
- La réévaluation positive Q020 après traitements fermés est le **point navigateur encore actif**, pas encore acquise à l’écriture de ce checkpoint.

Captures workspace `qa-20261014` : `audit-action-done-question-non-20261015.png`, `audit-nc-link-history-20261015.png`, `audit-premature-reevaluation-denied-20261015.png`. Ne pas utiliser `quality-target-kpi-container-fit-light.png` comme preuve du nouveau KPI : elle montre un contexte différent. Nouvelle capture réelle du KPI/dark/responsive encore nécessaire.

## Tests

- `50732d` :21/21 tests Audit calcul/projection PASS, avant ajout du cas Partiel de question ; celui-ci et le dernier décompte NC doivent être retestés.
- `da0f5e` :2/2 tests empilement drawer PASS.
- SQL moteur `262aa7`/`50732d` PASS : cycle complet sur fixture moteur rollback, signatures validation/clôture et immutabilité.
- SQL gouvernance `29971b`/`50732d` PASS : refus non-APPROVE/anon, isolation lecture tenant, snapshots/catalogues immuables, signature question/thème, refus thème incomplet, invalidation après nouvelle réponse. Simulation d’un thème complet uniquement en rollback ; aucun Oui industriel persisté.
- TypeScript `410671`/`c3d40c` PASS avant derniers ajouts métadonnées/synthèse/empilement.
- ESLint ciblé `c95d7a` PASS avant derniers ajouts. Pas un PASS lint global.
- Nouveaux helpers privés contrôlés `92a06a` : ACL `{postgres=X/postgres}`. Aucune exposition RPC supplémentaire.
- **Build final courant NON exécuté.** Le build antérieur ne couvre pas ce moteur.

## Suite exacte

1. Finir la réévaluation positive QA Q020 et son historique ; ne modifier ni E1 ni ACT9. Vérifier registre Actions, liens retour, reload et nouveaux champs metadata.
2. QA visuelle Audit light/dark et390/768/1024/1440, flèche22thèmes/fullscreen et drawers imbriqués/Escape/focus ; compléter garde des mutations concurrentes si nécessaire.
3. Compléter preuve SQL de continuité NC/actions et derniers changements, aide Audit, couverture CTA Projet360.
4. Reprendre CRUD/configuration interrompu, notamment Client portefeuille utilisant encore FK legacy `project_clients`, sans mapping automatique, sans réécriture NOVA ; matrices et contrôles inter-modules.
5. Gates techniques finaux obligatoires puis verdict honnête ; aucune certification globale anticipée.

NOVA conserve NOGO24/E1 partielle/ACT9 critique ouverte/réalisé absent/RETEX validé distinct. Founder : identité active mais aucun accès normal dans les10fixtures, `GLOBAL_TEMPLATE_PUBLISH_BY_FOUNDER=NOT_VERIFIED_BY_QA_FIXTURE`. Ne pas créer/activer/élargir un compte pour cette preuve.
