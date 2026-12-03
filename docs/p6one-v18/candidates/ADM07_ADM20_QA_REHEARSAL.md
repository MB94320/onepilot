# ADM-07 et ADM-20 — Recette QA des profils et délégations Projet

Utiliser le build servi sur `https://p6one-qa.test:8443`, les sessions applicatives ordinaires et exclusivement les comptes synthétiques de Supabase DEMO. Effectuer toute attribution ou révocation sous l’autorité Founder AAL2, avec le périmètre et le motif de recette autorisés. Ouvrir le harnais de lecture sous une session distincte du bénéficiaire, avec son MFA habituel.

| Cas | Bénéficiaire | Projet de recette | Action à vérifier |
| --- | --- | --- | --- |
| Directeur de projets | `asteria-industries.approver`, principal `manager` | `PRJ-2026-001`, Opportunité synthétique AST | Délégation Projets / READ / Projet |
| Chef de projet | `nexa-conseil.approver`, principal `manager` | `PRJ-2026-001`, Opportunité synthétique NEX | Délégation Projets / READ / Projet |
| Profil additionnel | `orion-freelance.reader`, principal `external` | `PRJ-2026-001`, Opportunité synthétique ORI | Affectation du profil Membre sur le projet |

Les deux adhésions `manager` sont hors du catalogue d’affectation ADM-07 actif. Leurs scénarios vérifient la délégation individuelle sur un projet et les effets applicatifs côté bénéficiaire. Le scénario ORION vérifie l’affectation additionnelle. Le profil Membre apporte actuellement la lecture Projets et Finance sur un projet précis selon les droits effectifs de la session.

## Séquence à exécuter pour chaque ligne

1. **Avant**. Vérifier la session Founder, le tenant actif et le rôle principal du bénéficiaire dans **Administration → Utilisateurs & accès**. Identifier les éventuelles délégations existantes. Si le projet est déjà lisible par le bénéficiaire, conserver la preuve et arrêter ce scénario avant l’attribution. Avec l’acteur bénéficiaire sous AAL2, établir le refus initial en utilisant la commande ci-dessous avec `--expect-denied`.
2. **Attribution**. Pour ASTERIA et NEXA, ouvrir **Gérer les délégations → Attribuer → Projets → READ / Projet** puis sélectionner le projet exact. Pour ORION, ouvrir **Rôles additionnels par projet → Affecter un profil projet → Profil Membre** puis sélectionner le projet exact. Prendre une échéance courte couvrant la recette et un motif propre au cas. Confirmer, relever l’identifiant de la règle et le compte cible, puis relire après F5.
3. **Effet côté bénéficiaire**. Relancer le harnais avec `--expect-visible`. Il contrôle le bon acteur, AAL2, l’organisation, la réponse sur le projet exact, la persistance après F5 et le refus intertenant. Pour l’affectation ORION, le résultat ne couvre l’accès Finance que si un second parcours Finance réel fournit sa propre preuve.
4. **Révocation**. Révoquer uniquement l’identifiant créé pour la recette depuis le même écran, avec un motif de restauration. Avant la clôture, relire la fiche après F5, vérifier la disparition de la délégation active ou l’état **Révoqué**, puis relancer le harnais avec `--expect-denied`. Terminer la révocation même si l’étape 3 échoue tant que l’interface d’administration reste disponible.
5. **Audit**. Relever les événements `admin.access_delegation.create` et `admin.access_delegation.revoke` ou `admin.project_role_assignment.create` et `admin.project_role_assignment.revoke`, selon le cas. Faire correspondre l’organisation, l’identifiant et le motif exacts. Si la sortie du harnais indique `PROJECT_READ_PARTIAL_SOURCES`, documenter la couverture effective.

```powershell
node scripts/verify-admin-adm20-qa-browser.mjs BUILD director --expect-denied
node scripts/verify-admin-adm20-qa-browser.mjs BUILD lead --expect-denied
node scripts/verify-admin-adm20-qa-browser.mjs BUILD external --expect-denied
```

Remplacer `BUILD` par l’identifiant vérifié. Réutiliser la commande du seul cas en cours avec l’attente indiquée à chaque étape. La recette de Directeur/Chef de projet reste bornée à READ sur le projet. Les actions d’approbation, de responsabilité opérationnelle et d’autres modules nécessitent leurs propres preuves.
