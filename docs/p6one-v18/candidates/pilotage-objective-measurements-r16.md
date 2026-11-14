# Pilotage · Saisie datée des mesures

Statut **candidat hors migrations actives**. Le lot R16 livre la consultation de l’historique dans la fiche Objectifs. La fonction SQL et son retour arrière sont dans les fichiers voisins. La recette SQL se lance avec psql -f dans une base PostgreSQL 17 neuve p6one_pilotage_r16_synthetic, accessible par socket Unix uniquement. Elle utilise un registre d’autorité synthétique et exerce le SQL candidat, les ACL, les politiques et la transaction réels.

## Contrat observé

Le schéma versionné contient une clé étrangère composite organisation–objectif et une unicité par organisation, objectif et date. La migration historique accorde directement à authenticated les quatre opérations avec une RLS fondée sur l’appartenance à l’organisation. Les migrations actives ne contiennent pas le RPC de saisie de mesure et le déclencheur de la table met à jour updated_at. Il n’enregistre pas d’événement métier. Vérifier les droits, les politiques et les dépendances effectifs sur le clone avant toute évolution.

## Contrat candidat

- Ajouter un RPC à liste d’arguments fermée, appelé avec la session utilisateur. Réévaluer les décisions Pilotage READ et WRITE à chaque appel. Exiger un utilisateur identifié et une décision strictement vraie pour chaque action. Verrouiller l’objectif canonique, non archivé et dans la même organisation, avant de lire la cible et l’unité. Pour un projet rattaché, appliquer aussi sa visibilité canonique dans le même tenant. Toute autorité manquante ferme la commande.
- Exiger une date valide et non future en UTC, une valeur représentable en numeric(18,4), une confiance explicite entre 0 et 100 et une référence de provenance textuelle bornée. Le schéma historique rend la confiance obligatoire. Préserver les zéros. Le serveur compose l’instantané de saisie avec la référence métier, la cible, l’unité et l’identité de l’auteur. Le navigateur ne choisit ni le tenant canonique, ni l’auteur, ni la cible enregistrée. Valider le jour de référence avant tout raccordement si un calendrier tenant canonique devient disponible.
- Insérer une ligne et son événement dans canonical_audit_events dans la même transaction. L’événement conserve l’auteur, l’organisation, l’identifiant de la mesure et un identifiant de demande stable. Une répétition exacte de cette demande renvoie son reçu initial. Une autre demande pour la même date renvoie un conflit explicite. Ne pas remplacer un historique par upsert. Le registre courant et son objectif restent distincts de l’historique.
- Fermer les écritures directes authentifiées de cette seule table dans le candidat, après inventaire des consommateurs effectifs. Conserver les lectures permises. Le RPC exécute uniquement la commande autorisée avec un rôle dédié au minimum nécessaire, search_path fixé, noms qualifiés et EXECUTE limité au rôle applicatif. Le maintien d’anciens accès d’administration nécessite une décision explicite.

## Raccord applicatif et activation

La fiche Objectifs appelle la commande via sa route de mesure. Le contrôle `P6ONE_PILOTAGE_MEASUREMENT_COMMAND_ENABLED` reste désactivé par défaut. Le formulaire reste indisponible tant que ce contrôle est désactivé. Avant toute activation sur une cible autorisée, valider l’identité de la cible, l’installation exacte du candidat, les autorisations effectives et le rollback. Pour revenir en lecture seule, désactiver le contrôle avant tout retrait de la fonction. La commande produit ensemble la mesure et son audit, puis l’application rafraîchit l’historique et invalide le cockpit concerné.

## Recette transactionnelle et rollback

Sur le clone autorisé, relever les définitions, propriétaires, ACL et politiques exacts avant application. Utiliser des acteurs synthétiques normaux sous authenticated. Vérifier mesure de zéro, source et cible capturée, rejeu identique, conflit de date, valeurs invalides, objectif archivé, tenant différent et retrait du WRITE entre ouverture et clic. Vérifier l’absence de ligne et d’audit pour chaque refus, exactement une ligne et un événement pour le succès, ainsi que l’annulation de la mesure si l’écriture de l’audit échoue. Terminer la recette par ROLLBACK et contrôler les mêmes comptages qu’au départ.

Pour le retour arrière du candidat, retirer d’abord le formulaire et le droit d’appeler le RPC. Retirer ensuite la fonction dans la même transaction que la remise en état explicitement approuvée des ACL et politiques capturées. Conserver les mesures et événements déjà enregistrés. La réouverture de l’écriture historique aux membres exige une décision séparée.
