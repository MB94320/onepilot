# OTD / DoD — décision utilisateur et raccordement local

REMOTE_MUTATION=NONE. Aucun SQL, fixture persistante, Auth, droit, grant, RLS,
service, compteur, référence ou donnée NOVA modifié par ce delta.

## Règle retenue

- Une livraison est comparée à la dernière révision BASELINE VALIDATED applicable
  **avant son événement réel**, par identifiants tenant/projet/livrable, jamais par nom.
- La baseline initiale est conservée distinctement. Une validation postérieure à
  la livraison ne peut pas changer sa référence historique.
- Source existante : snapshots documentaires BASELINE schemaVersion2, immuables
  après validation. Leur échéance est replannedDate, sinon plannedDate **dans le
  snapshot approuvé**, jamais la replanification vivante de la fiche.
- Le contrat de gouvernance actuel n'a pas de champ d'effet différé : validated_at
  est son seul horodatage d'entrée en vigueur disponible. Aucune date narrative
  de contenu n'est interprétée comme une validation.
- Les actuals sont des dates sans heure. Si une approbation se situe le même jour
  UTC que l'événement, l'ordre n'est pas prouvable : mesure indisponible, pas choix
  arbitraire de V1/V2. Les timestamps avec offset sont normalisés avant ce contrôle.
- Calendrier : explicite du projet/planning/baseline uniquement. Aucun lien de ce
  type ni règle de repli organisationnelle canonique n'a été démontré dans le modèle
  actuel. La projection courante retourne donc calendar=null. Aucun calendrier RH,
  lundi–vendredi, pays ou jour férié n'est inventé.
- OQD utilise first_time_right booléen réel, jamais la seule acceptation client.

## Architecture

Le calcul reste dans `src/lib/business/metrics.ts` et businessDelay existant.
DeliveryFact accepte le calendrier propre à chaque fait ; un null explicite n'est
pas remplacé par le calendrier d'un autre projet. Pas de second moteur Livrables.
Les vues Qualité, Analytics Projet et synthèse Projet consomment le même report.
L'ancien ratio onTime/dueDeliveries et la somme de delay_business_days vivants ont
été retirés de la synthèse Projet. Son affichage DoD null ne devient plus «0 j».

La projection GET delivery-baselines utilise le même client de session, entitlement
Projet et RPC p6_project_record_detail que le GET gouvernance existant. Garde READ
tenant/projet conservé côté RPC ; aucun service_role, table privée, droit dérivé ou
mutation. Au plus100projets par requête,4lectures parallèles ; seuls les identifiants,
versions, dates approuvées et échéances de livrables sont retournés. Les snapshots
complets/personnes/critères/autres données ne sont pas sérialisés dans la réponse.
Erreur ou refus d'accès = indisponible, sans détail SQL exposé.

Le contexte historique est reconstructible et visible dans «Références des mesures
OTD / DoD» : baseline initiale/applicable, version/id, échéance, date effective,
actual, date de mesure, calendrier/version si renseignés. Aucun nouveau master ni
snapshot persistant parallèle. Ce bloc READ n'ajoute pas d'export de données.
Chargement initial distinct d'une source absente ; couleurs du readout null neutres.

## Résultat QA réel

Session normale sur3002, Chrome100%, lecture seule des Livrables. Le contexte source
est chargé via le RPC existant. Quatre livraisons ont une date réelle13/10 et une
approbation le même jour : baseline initialeV1 visible, référence applicable non
prouvable à cette précision. OTD non renseigné ; aucun100% présumé. Les autres
livrables sans baseline restent non renseignés. Calendrier projet non raccordé,
DoD non disponible. OQD manquant reste non renseigné malgré acceptation client.

APP_EXPANDED OTD : client/scroll1439×899 identiques, document.fullscreenElement
absent. Capture finale neutre1440×900, sans scroll interne ; aucune nouvelle preuve
de numérotation/WBS/RACI/flèche rejouée. Cela valide les garde-fous, **pas l'existence
de mesures numériques historiques impossibles à démontrer avec ces données**.

## Verdicts de la règle et du raccordement

DELIVERABLE_OTD_CANONICAL_ENGINE = PASS
DELIVERABLE_DOD_CANONICAL_ENGINE = PASS
DELIVERABLE_APPLICABLE_BASELINE = PASS
DELIVERABLE_NO_RETROACTIVE_REBASELINE = PASS
DELIVERABLE_PROJECT_CALENDAR_CANONICAL = PASS (refus du repli non démontré)
DELIVERABLE_NO_INVENTED_CALENDAR = PASS
DELIVERABLE_MISSING_DATA_NEUTRAL = PASS
DELIVERABLE_OQD_NOT_CLIENT_ACCEPTANCE_PROXY = PASS

CALENDAR_DATA_AVAILABLE_IN_QA = NO
HISTORICAL_ACTUAL_TIME_PRECISION_AVAILABLE_IN_QA = NO

Ces verdicts ne déclarent ni QUALITY_GOLDEN_FINAL ni le freeze global. Les gates
techniques finaux, la revue inter-modules et NOVA final restent distincts.
