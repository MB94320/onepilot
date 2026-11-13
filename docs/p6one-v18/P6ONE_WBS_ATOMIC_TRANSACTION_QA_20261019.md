# WBS — sauvegarde atomique et isolation QA

Périmètre strict : clone local `p6one_business_completion_20261012a`.
REMOTE_MUTATION=NONE. Autorisations humaines directes : correctif tâche/liens puis
simulation SQL locale des seuls Owners QA actifs en BEGIN/ROLLBACK.

## Opération et diff

Migration `20261019163540_p6one_wbs_task_dependency_transaction.sql`.
Le corps de l'opération INVOKER existante
`public.p6_project_record_command(uuid,text,uuid,uuid,jsonb,text)` accueille
`wbs_task_save`. Les autres opérations délèguent au même moteur de gouvernance.
Même OID, signature, propriétaire, configuration et ACL ; aucune nouvelle fonction,
aucun EXECUTE accordé, aucune policy, RLS, membership, rôle ou service modifié.

Une requête UI → une opération métier DB : tâche + diff KEEP/ADD/UPDATE/REMOVE.
Liens conservés : identité, date de création et paramètres non édités préservés.
Verrous projet/tâche/liens et baselines optimistes empêchent les écrasements
évidents entre sauvegardes. Aucun DELETE ALL suivi d'une reconstruction.

## Ordre exécuté

1. Rehearse (`9fa0c3`) : migration et cas complets dans transaction ROLLBACK.
2. Diff exact : un seul corps de fonction, aucun delta métier/sécurité/générateur.
3. Apply (`9f4332`) : migration seule, aucune simulation/fixture dans le COMMIT.
4. Verify (`6c97ec`) : cas post-application sous SAVEPOINT puis ROLLBACK extérieur.
5. Chrome QA normal, Admin existante,1440×900, zoom100% : ADD/UPDATE/REMOVE,
   chaque Save suivi de F5/relecture. Aucune réponse d'audit ni preuve métier créée.

`scripts/verify-wbs-transaction-qa.ps1` verrouille le nom de DB et compare les
empreintes des tables Projet, membership/grants, compteurs/politiques de
numérotation, ACL, rôles, RLS, policies, triggers et définitions des fonctions.
Il exclut toute simulation du mode Apply. Ne pas réappliquer la migration acquise.

## Cas SQL rollback

| Cas | Attendu / obtenu |
| --- | --- |
| A : tâche seule | Champ tâche modifié, dépendances strictement inchangées — PASS |
| B : ajouter | Nouveau lien et tâche ensemble ; ancien lien conservé — PASS |
| C : retirer | Seul lien désélectionné retiré — PASS |
| D : paramètre | Identité/type/created conservés, seul décalage édité — PASS |
| E : mixte | KEEP/ADD/REMOVE exacts — PASS |
| F : erreur intermédiaire réelle | lag NULL viole NOT NULL après UPDATE tâche ; tâche, liens, progression et audit intégralement rollbackés — PASS |
| G : référence WBS | Tentative de mutation rejetée — PASS |
| H : tenant étranger / soi-même / doublon | Refus ; lecture étrangère vide, UPDATE/DELETE étrangers zéro ligne — PASS |
| Versions tâche / liens obsolètes | Conflit explicite, pas d'écrasement — PASS |

## Simulation d'identité limitée

`SET LOCAL ROLE authenticated` et claims locaux reproduisent uniquement les
identités QA existantes ; aucune clé/JWT signé/service_role n'a été lu ou utilisé.

| Contexte | Opération | Résultat |
| --- | --- | --- |
| Owner QA A, tenant `a5700000-0000-4000-8000-000000000001` | Modifier sa tâche de contrôle | Autorisé sous droits existants |
| Même Owner A → tenant B `a5700000-0000-4000-8000-000000000002` | Lire tâche/lien | Invisibles sous RLS |
| Même Owner A → B | Ajouter prédécesseur B | Refus |
| Même Owner A → B | UPDATE/DELETE lien B | Zéro ligne affectée ; RPC cible étrangère refusé |
| Owner QA B existant | Préparer deux tâches/lien de contrôle B | Autorisé selon son contexte existant, intégralement rollbacké |

Les objets simulés ne sont pas NOVA. Après rollback, empreintes métier/sécurité
identiques à celles d'avant les cas. Aucune fixture persistante créée par les tests SQL.

## Preuve Chrome et DB réelle

Projet de contrôle PRJ-2026-000001, tâche QA-LOT
`a6b60000-0000-4000-8000-000000000010`, prédécesseur QA-ETU `…0011`.

- INSERT lien `27111958-0b66-4562-ac24-eb04518ce2b3` à16:59:36.147031UTC,
  FS/0/non critique ; Save/F5/relecture du formulaire PASS.
- UPDATE même lien à17:01:04.110490UTC : SS/−2/critique ; identifiant et created_at
  inchangés, Save/F5/relecture PASS.
- DELETE du seul lien de recette à17:01:55.840656UTC ; Save/F5/relecture sans
  prédécesseur PASS. Le graphe initial du contrôle est rétabli, sans autre suppression.
- Trois couples événements tâche/liens au même timestamp transactionnel, acteur UI
  réel `bbd4e1cb-208d-430e-ab55-d4f278da415c`. Référence QA-LOT et37.3750 conservés.
- Capture : workspace/qa-20261014/wbs-atomic-link-f5-1440-zoom100-20261019.png.
- Contrôle NOVA en lecture :0nouvel événement depuis16:50UTC ; aucune recette sur NOVA.

## Verdicts du correctif

```text
WBS_TASK_DEPENDENCY_TRANSACTION = PASS
WBS_SAVE_ATOMIC = PASS
WBS_DEPENDENCY_ADD = PASS
WBS_DEPENDENCY_UPDATE = PASS
WBS_DEPENDENCY_REMOVE = PASS
WBS_DEPENDENCY_KEEP_PRESERVED = PASS
WBS_DEPENDENCY_PARAMETERS_PRESERVED = PASS
WBS_PARTIAL_SAVE_IMPOSSIBLE = PASS
WBS_TRANSACTION_ROLLBACK = PASS
WBS_REFERENCE_IMMUTABILITY_PRESERVED = PASS
WBS_CROSS_TENANT_GUARD = PASS
WBS_RLS_UNCHANGED = PASS
WBS_AUDIT_COHERENT = PASS
WBS_F5_PERSISTENCE = PASS
QA_AUTH_CONTEXT_SIMULATION = PASS
QA_CROSS_TENANT_WBS_READ_GUARD = PASS
QA_CROSS_TENANT_WBS_WRITE_GUARD = PASS
QA_CROSS_TENANT_DEPENDENCY_GUARD = PASS
QA_SIMULATION_ROLLBACK_ONLY = PASS
QA_NO_SECRET_READ = PASS
QA_NO_AUTH_MUTATION = PASS
QA_NO_RBAC_MUTATION = PASS
QA_NO_RLS_MUTATION = PASS
NOVA_UNCHANGED = PASS
```

Ces verdicts couvrent le correctif WBS, pas le freeze global du produit.
