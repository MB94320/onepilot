# Commande serveur des périodes Finance

Le commit `9e2fa17` raccorde le formulaire Finance à la commande serveur. Le serveur relit la période, détermine les champs modifiés et contrôle les sous-modules correspondants ainsi que le droit WRITE canonique.

Les fichiers `*.candidate` et le patch conservent la proposition historique issue de `5600920`.

Les tests vérifient le contrat de commande, les refus et les conflits de révision. La persistance avec des rôles réels reste à recetter sur une cible d’écriture autorisée. Les écritures hors de cette commande restent régies par les ACL et les politiques RLS existantes.
