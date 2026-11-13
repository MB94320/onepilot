# Audit historique — correction et réparation QA gouvernées

Statut : correctif appliqué **uniquement** au clone `p6one_business_completion_20261012a`.
Autorisation utilisateur directe reçue avec répétition ROLLBACK obligatoire.
Production exclue ; aucune modification de rôle, grant, membership, ACL, RLS ou service.

## Défaut réellement reproduit

Audit `AST-AUD-2026-03`, ID `353a516e-7153-4f44-9ad3-5451489cc9b5`, Projet Atlas,
pas NOVA. Statut historique `completed`, ancien workflow `planned`, sans snapshot.
Le formulaire exposait ce statut, mais l’API le refusait lors d’un amendement de note.
Après correction de cette incohérence, un enregistrement normal Sophie a révélé
que le trigger recalculait le résultat depuis des entrées historiques non capturées.

Événement exact conservé : `addeea12-b300-4e2c-82cc-15d42d7f2c44`,
16/10/2026 08:54:19UTC, acteur Sophie `5aa2ba65-467d-42c3-a1bf-bf36331d6afb`.
`before_data` contient intégralement l’état précédent ; aucune valeur n’a été déduite.
Le commentaire QA conserve le commentaire antérieur. Aucun autre audit n’a subi ce test.

## Correction fonctionnelle

Migration `20261016150000_p6one_audit_legacy_metadata_preservation.sql`, SHA256
`BA726330708E3A6538E6EA754A642C5469E23C848E8AAF37CB02A0C91405504D` :

- les métadonnées autorisées d’un ancien audit terminé restent amendables et auditées ;
- résultats, état terminal, référentiel et validations ne sont pas réécrits ;
- refresh exclut désormais aussi le statut terminal historique ;
- les nouvelles réponses à un audit terminé sont refusées ;
- les gardes WRITE, entitlement, scope, immutabilité moderne et clôture restent en place ;
- CREATE OR REPLACE conserve owners/ACL ; aucune nouvelle fonction publique ni droit accordé.

UI/API : création explicitement Planifiée, statut historique conservé sans possibilité
de le fabriquer ou le dégrader. Catalogue commun `auditMetadataPolicy.ts`.
Les champs optionnels NULL inchangés ne sont plus backfillés en titre par défaut
ou chaîne vide lors d’un simple amendement de note. `updated_at` progresse lors
des amendements API pour que la garde de concurrence ne reste pas sur sa date initiale.
Le détail distingue score historique enregistré et nouveau calcul ; un ancien audit
terminé ne propose pas de fabriquer rétroactivement son référentiel Quality Target.

## Restauration autorisée — six champs exclusivement

Script QA séparé `tests/business-completion/audit-legacy-qa-repair.sql`, non destiné
à la production. Cible DB/ID/acteur/événement/hashes vérifiés avant tout UPDATE.
Une branche de réparation transactionnelle privée autorise ce seul UPDATE exact
après les contrôles d’authentification/scope existants. La fonction définitive est
restaurée et comparée avant la fin du DO : aucune branche de contournement n’est
committée. Aucun trigger désactivé, aucun événement effacé ou réécrit.

| Champ | Valeur altérée par le recalcul | Valeur exacte du journal restaurée |
|---|---|---|
| assessment | calcul vide non évalué | objet historique vide `{}` |
| overall_score | NULL | 88.00 |
| decision | Non évaluée | approved_with_actions |
| checklist_status | not_started | completed |
| action_plan_required | false | true |
| action_plan_status | not_required | open |

Le commentaire QA et toutes les autres colonnes restent inchangés pendant cette
réparation. Le statut historique n’est pas une nouvelle validation P6ONE.

### Répétition puis application

- Premier essai ROLLBACK : assertion PL/pgSQL ambiguë, corrigée ; aucune application
  persistante dans cet essai `d73843`.
- Répétition complète PASS `16051e`, sortie ROLLBACK ; diff exact des six champs.
- Après vérification du rollback, même transaction/assertions puis COMMIT `a8b0b0`.
- Événement de réparation 09:00:47UTC : acteur NULL (opération système locale
  autorisée), seuls ces six champs modifiés. Le journal source est intégralement conservé.
- Comparaison : autres audits, réponses, Actions, NC, tous projets dont NOVA,
  événements canoniques, rôles, memberships, ACL/RLS et owners/config des fonctions
  identiques. Les seules lignes métier restaurées sont celles de cet audit unique.

### Recette normale après application

Session Sophie normale, UPDATE commentaire QA seulement → Enregistrer → F5 →
rouvrir et lire la valeur persistée. Événement 09:03:03UTC `b9529b` :
acteur Sophie, champs modifiés uniquement `comments` et `updated_at`.

Comparaison avant/après :

- résultat historique hors commentaire/date : `d9efade344dfd396982c3911aeffab2f`, identique ;
- NOVA : `b7adff282fbd61e66a5273703ea4d1b2`, identique ;
- autres audits : `a770dd2dca1211d755430a748d429e6d`, identique ;
- ACL `9c2af85a52332667327a112659537c94`, RLS `29f2388140140b3ad8711913875458ba`, identiques ;
- rôles et memberships identiques ; aucun JWT signé, aucun secret JWT/service_role utilisé.

Chrome détail : 88%, « Validé avec actions », « Résultat historique conservé »,
pas de CTA de préparation de template. Capture workspace :
`qa-20261014/audit-legacy-preserved-result-dark-20261016.png`.

## Tests et limites

- SQL installé : trois audits terminés, métadonnées transitoires, refresh neutre,
  refus modification score/réponse ; PASS `1690f6`, ROLLBACK intégral.
- Régression SQL résultat signé moderne : PASS `8ecfc1`, ROLLBACK intégral.
  Identité SQL synthétique existante, aucune signature/token secret ni droit changé.
- Applicatif ciblé : suite étendue203/203 PASS `554477`.
- Typecheck PASS `155dde` avant les derniers deltas d’affichage ; dernière passe
  session15726 à relever. Lint ciblé après derniers deltas PASS `ecd3f2`.
- Aucun nouveau audit, aucune réponse industrielle, aucun résultat NOVA changé.
- Ce correctif PASS ne vaut pas certification CRUD/configuration globale ni freeze.
