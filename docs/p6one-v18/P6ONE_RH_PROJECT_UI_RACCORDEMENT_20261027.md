# Raccord RH/Projet — autorise et applique au banc RH

Le GO utilisateur complementaire a remplace le refus automatique initial. Raccord applicatif implemente et prouve sur3003 ; projection positive IAB, frontieres API, restauration exacte et nouvelle Auth refusant Projet acquises. Voir STATE et quatre preuves RH_PROJECT_* applicatives du registre. Aucun freeze RH.

Le texte suivant conserve la proposition historique et ses limites ; son statut attente ne represente plus la decision courante.

---

# Raccord de la projection Ressources dans Projet — décision attendue

État : proposition non appliquée. Le contrôle automatique a refusé l’écriture de ce delta, considéré hors du périmètre exact RPC/gardes autorisé. Aucun des fichiers applicatifs listés ci-dessous n’a été créé/modifié par cette proposition.

## Résultat serveur acquis

Le RPC minimal et les deux gardes exactes ont été installés sur le seul banc RH après huit contrôles positifs/négatifs transactionnels avec rollback. Sept contrôles via Auth/REST normal réussis : positif Writer, refus Reader/outsider/autre projet/autre tenant/sans READ/sans entitlement. Fonction et données retournées bornées ; aucune donnée RH privée.

La fixture temporaire est RESTAURÉE EXACTEMENT. Empreintes initiale/finale des versions de plan, abonnements, entitlements, grants et memberships identiques ; données métier inchangées. Nouvelle connexion Writer : Projet/READ false, RPC refusé42501. Aucun grant Projet ou abonnement Projet activé restant. La fonction technique autorisée reste installée.

## Pourquoi la preuve UI est encore PENDING

La page Projet complète charge aussi les domaines Action, risques, GED, audits et autres tables absentes du banc RH. Les porter élargirait inutilement la recette et le périmètre autorisé. L’API Staffing existante appelle encore le RPC de gouvernance complet. La preuve du RPC minimal ne vaut pas preuve du graphique Projet ni de sa matrice au navigateur.

## Delta proposé, concret et borné

| Fichier / famille | Changement proposé | Limite |
|---|---|---|
| API Staffing Projet existante + adaptateur de lecture | Appeler p6_project_resource_scope ; compatibilité ancienne par le RPC de gouvernance existant uniquement si cette fonction précise est absente | Aucun fallback après refus/erreur interne ; aucune garde contournée |
| Projection serveur Skills | Exigences Staffing du projet, catalogue canonique requis, évaluations minimisées de sa population | Resources/READ obligatoire, aucun contact/coût/commentaire RH privé, pagination existante |
| Vue en lecture seule projects/[id]/ressources | Réutiliser la shell Projet, ProjectResourceWorkloadChart et ResourceSkillMatrix | Aucun second moteur, aucune édition ni nouvelle permission ; deux vues Capacité/Compétences, contexte F5 |
| Projection serveur export | Intersection des droits Ressources/EXPORT et Projet/EXPORT | READ seul laisse Copier/Exporter indisponibles ; fail-closed si permission non reconnue |

Aucune modification SQL supplémentaire, QA3002, NOVA, Commerce/GED, Auth/MFA, compte, rôle ou droit réel. La fixture temporaire déjà autorisée serait réactivée uniquement pendant les contrôles UI, puis restaurée avec reçu et nouvelle décision Auth.

## Reprise après autorisation

1. Réutiliser les trois fonctions déjà installées ; ne pas rejouer le premier préflight qui exige leur absence.
2. Adapter le runner de fixture pour reconnaître et vérifier leurs empreintes, sans recréation.
3. Écrire le delta applicatif ci-dessus, tests ciblés de refus/fallback/export et types/lint.
4. Réactiver la fixture autorisée, prouver le rendu réel, unités/modes/matrice/F5 et refus ; restaurer même sur échec.
5. Fermer uniquement les preuves réellement obtenues et poursuivre les écarts RH restants. Freeze toujours interdit tant que MAJOR/PENDING requis subsistent.
