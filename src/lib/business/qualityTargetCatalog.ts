/** Immutable source baseline: do not mutate version1; publish a new version for future changes. */
export const qualityTargetCatalog = {
  "id": "QUALITY_TARGET_P6ONE",
  "version": 1,
  "title": "QUALITY TARGET — P6ONE",
  "sourceReference": "ADM234_SU_35_10",
  "sourceSha256": "27F4915A860FA4C74D33CA659BAE3FF101A9469B4D649B133B336CE0D66F6087",
  "sourceThemeCount": 22,
  "sourceQuestionCount": 175,
  "scoring": {
    "questionWeight": 1,
    "yes": 1,
    "partial": 0.5,
    "no": 0,
    "na": "EXCLUDED",
    "conform": 80,
    "partialThreshold": 65
  },
  "themes": [
    {
      "id": "QT-01",
      "order": 1,
      "title": "Gestion des Exigences",
      "scope": "delivery",
      "sourceSlide": 9,
      "descriptionSlide": 7,
      "raciSlide": 8,
      "description": "Spécifier les exigences, démontrer leur respect et gouverner leurs évolutions. Tracer contrat, cahier des charges et exigences critiques dans le registre canonique ; conserver les preuves, impacts, demandes d’évolution et avenants.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q001",
          "sourceId": "Q001",
          "order": 1,
          "sourceSlide": 9,
          "title": "Les exigences sont identifiées et tracées dans un outil de traçabilité des exigences",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q002",
          "sourceId": "Q002",
          "order": 2,
          "sourceSlide": 9,
          "title": "Les exigences du contrat (s'il existe) sont tracées dans cet outil",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q003",
          "sourceId": "Q003",
          "order": 3,
          "sourceSlide": 9,
          "title": "Les preuves du respect des exigences sont identifiées et enregistrées",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q004",
          "sourceId": "Q004",
          "order": 4,
          "sourceSlide": 9,
          "title": "Les évolutions des exigences sont identifiées et tracées dans un outil de traçabilité des exigences",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q005",
          "sourceId": "Q005",
          "order": 5,
          "sourceSlide": 9,
          "title": "Suite à une demande d'évolution, les impacts ont été identifiés et mesurés, et une demande d'avenant a été faite",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q006",
          "sourceId": "Q006",
          "order": 6,
          "sourceSlide": 9,
          "title": "La traçablité des exigence à été mise à jour depuis moins de 6 mois",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q007",
          "sourceId": "Q007",
          "order": 7,
          "sourceSlide": 9,
          "title": "Les exigences spéciales sont identifiées et tracées dans outil de traçabilité des exigences pour des projets aéronautique, spatiale et défense",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q008",
          "sourceId": "Q008",
          "order": 8,
          "sourceSlide": 9,
          "title": "Les éléments critiques et caractéristiques clés associés aux exigences spéciales sont identifiés pour des projets aéronautique, spatiale et défense",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q009",
          "sourceId": "Q009",
          "order": 9,
          "sourceSlide": 9,
          "title": "Les exigences liées au contrôle des exportations sont identifiées et tracées dans un outil de tracabilité des exigences",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q010",
          "sourceId": "Q010",
          "order": 10,
          "sourceSlide": 9,
          "title": "La checklist Export-Control est renseignée, archivée et transmise au responsable Export-Control",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-02",
      "order": 2,
      "title": "Risques et Opportunités",
      "scope": "delivery",
      "sourceSlide": 12,
      "descriptionSlide": 10,
      "raciSlide": 11,
      "description": "Anticiper les problèmes et opportunités, réduire leurs impacts et favoriser les objectifs. Reprendre les risques AVV et exigences spéciales, évaluer criticité et impact financier, suivre les actions canoniques et communiquer les risques lors des revues.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q011",
          "sourceId": "Q011",
          "order": 11,
          "sourceSlide": 12,
          "title": "Les risques et opportunités sont identifiés et tracés via un outil de suivi des risques",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q012",
          "sourceId": "Q012",
          "order": 12,
          "sourceSlide": 12,
          "title": "Le registre canonique des risques reprend les risques et opportunités du dossier AVV.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q013",
          "sourceId": "Q013",
          "order": 13,
          "sourceSlide": 12,
          "title": "Le suivi des risques intègre les risques et opportunités issus de la revue des exigences",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q014",
          "sourceId": "Q014",
          "order": 14,
          "sourceSlide": 12,
          "title": "Le suivi des risques intègre les risques et opportunités issus de la revue de lancement",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q015",
          "sourceId": "Q015",
          "order": 15,
          "sourceSlide": 12,
          "title": "La criticité des risques est évaluée, tracée et suivie",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q016",
          "sourceId": "Q016",
          "order": 16,
          "sourceSlide": 12,
          "title": "L'impact financier lié aux risques est évalué, tracé et suivi",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q017",
          "sourceId": "Q017",
          "order": 17,
          "sourceSlide": 12,
          "title": "Le statut des risques est évalué, tracé et suivi",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q018",
          "sourceId": "Q018",
          "order": 18,
          "sourceSlide": 12,
          "title": "Les actions de mitigation sont identifiées, tracées et suivies",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q019",
          "sourceId": "Q019",
          "order": 19,
          "sourceSlide": 12,
          "title": "Les risques et leurs actions sont examinés dans les revues de pilotage internes du projet.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q020",
          "sourceId": "Q020",
          "order": 20,
          "sourceSlide": 12,
          "title": "Les risques et les actions de mitigation diffusables associées sont communiqués au client",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-03",
      "order": 3,
      "title": "Planification",
      "scope": "delivery",
      "sourceSlide": 15,
      "descriptionSlide": 13,
      "raciSlide": 14,
      "description": "Livrer dans les délais avec des ressources adaptées. Définir WBS, tâches, dépendances, jalons, affectations et charge ; actualiser le planning en réunion d’avancement, analyser les glissements et communiquer les engagements au client.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q021",
          "sourceId": "Q021",
          "order": 21,
          "sourceSlide": 15,
          "title": "Un outil adapté à la planificationn des activités est mise en place",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q022",
          "sourceId": "Q022",
          "order": 22,
          "sourceSlide": 15,
          "title": "Un planning a été initialisé sur la base des activités du WBS avec ordonnancement et dépendance des tâches et des jalons",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q023",
          "sourceId": "Q023",
          "order": 23,
          "sourceSlide": 15,
          "title": "Une estimation du type, de la quantité, de la charge et de la disponibilité des ressources (matériel, personnes, équipement ou sous-traitants) a été menée par une ressource spécialiste de l'activité",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q024",
          "sourceId": "Q024",
          "order": 24,
          "sourceSlide": 15,
          "title": "Le planning affiche l'affectation des ressources aux tâches, la charge référencée de chaque tâche, ses dépendances",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q025",
          "sourceId": "Q025",
          "order": 25,
          "sourceSlide": 15,
          "title": "Les risques et impacts de glissements de planning sont connus, suivis et maîtrisés",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q026",
          "sourceId": "Q026",
          "order": 26,
          "sourceSlide": 15,
          "title": "Le planning est mis à jour suite à d'éventuelles modifications (glissements, évolutions…)",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q027",
          "sourceId": "Q027",
          "order": 27,
          "sourceSlide": 15,
          "title": "Le planning mis à jour est partagé à l'équipe projet",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q028",
          "sourceId": "Q028",
          "order": 28,
          "sourceSlide": 15,
          "title": "Le planning est communiqué au client (notamment suite à modifications)",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-04",
      "order": 4,
      "title": "Gestion des KPI",
      "scope": "delivery",
      "sourceSlide": 18,
      "descriptionSlide": 16,
      "raciSlide": 17,
      "description": "Aligner les mesures sur les objectifs et informer de façon fiable. Définir les KPI applicables, dont conformité des livrables et respect des délais ; partager le tableau de bord et suivre les plans d’action et leur efficacité quand les objectifs ne sont pas atteints.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q029",
          "sourceId": "Q029",
          "order": 29,
          "sourceSlide": 18,
          "title": "Les éléments de mesure de la Performance sont définis",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q030",
          "sourceId": "Q030",
          "order": 30,
          "sourceSlide": 18,
          "title": "Les objectifs du projet et les indicateurs associés sont définis",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q031",
          "sourceId": "Q031",
          "order": 31,
          "sourceSlide": 18,
          "title": "Les objectifs du projet comportent les objectifs spécifiques répondant aux besoins client ",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q032",
          "sourceId": "Q032",
          "order": 32,
          "sourceSlide": 18,
          "title": "Un indicateur sur la conformité des livrables est suivi",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q033",
          "sourceId": "Q033",
          "order": 33,
          "sourceSlide": 18,
          "title": "Un indicateur sur le respect des délais est suivi",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q034",
          "sourceId": "Q034",
          "order": 34,
          "sourceSlide": 18,
          "title": "Un tableau de bord à jour consolide le résultat des indicateurs",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q035",
          "sourceId": "Q035",
          "order": 35,
          "sourceSlide": 18,
          "title": "Le tableau de bord est revu et analysé lors du pilotage interne du projet.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q036",
          "sourceId": "Q036",
          "order": 36,
          "sourceSlide": 18,
          "title": "Ce tableau de bord est revu et analysé en COPIL externe avec le client",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q037",
          "sourceId": "Q037",
          "order": 37,
          "sourceSlide": 18,
          "title": "Un plan d'action, identifiant les responsables, états d'avancement et dates de fin planifiées et réalisées, est mis en place et suivi en cas d'objectifs non atteints",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q038",
          "sourceId": "Q038",
          "order": 38,
          "sourceSlide": 18,
          "title": "Les actions sont suivies à une fréquence conforme à celle définie",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q039",
          "sourceId": "Q039",
          "order": 39,
          "sourceSlide": 18,
          "title": "L'efficacité des actions est mesurée et tracée",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-05",
      "order": 5,
      "title": "Gestion des Réunions & Communication",
      "scope": "delivery",
      "sourceSlide": 21,
      "descriptionSlide": 19,
      "raciSlide": 20,
      "description": "Partager la bonne information, au bon format et au bon moment. Définir moyens, fréquence, objectifs et participants ; réaliser lancement et réunions internes/client, puis formaliser comptes rendus, actions, responsables et échéances.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q040",
          "sourceId": "Q040",
          "order": 40,
          "sourceSlide": 21,
          "title": "Les modalités de communication en interne et avec le client sont définies",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q041",
          "sourceId": "Q041",
          "order": 41,
          "sourceSlide": 21,
          "title": "Les moyens et la fréquence de communication sont appliqués conformément à ce qui a été défini",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q042",
          "sourceId": "Q042",
          "order": 42,
          "sourceSlide": 21,
          "title": "Les réunions, leur fréquence, leurs objectifs et les participants prévus sont définis",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q043",
          "sourceId": "Q043",
          "order": 43,
          "sourceSlide": 21,
          "title": "Les réunions internes et avec le client sont réalisées conformément à ce qui a été défini",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q044",
          "sourceId": "Q044",
          "order": 44,
          "sourceSlide": 21,
          "title": "La réunion de lancement est formalisée par un compte rendu identifiant les actions, les responsables associés et les dates objectif de clôture",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q045",
          "sourceId": "Q045",
          "order": 45,
          "sourceSlide": 21,
          "title": "Les réunions internes et avec le client sont formalisées par un compte rendu identifiant les actions, les responsables associés et les dates objectif de clôture",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-06",
      "order": 6,
      "title": "Vérification et Validation",
      "scope": "delivery",
      "sourceSlide": 24,
      "descriptionSlide": 22,
      "raciSlide": 23,
      "description": "Évaluer la conformité des produits intermédiaires et livrables. Identifier acteurs et objets soumis à contrôle ; utiliser des critères d’acceptation, adapter les checklists après NC et conserver les preuves de relecture indépendamment de la transmission et de l’acceptation client.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q046",
          "sourceId": "Q046",
          "order": 46,
          "sourceSlide": 24,
          "title": "Les modalités de V&V est définies",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q047",
          "sourceId": "Q047",
          "order": 47,
          "sourceSlide": 24,
          "title": "Les livrables soumis au V&V et leurs critères d'acceptation sont identifiés",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q048",
          "sourceId": "Q048",
          "order": 48,
          "sourceSlide": 24,
          "title": "Les acteurs du V&V sont identifiés",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q049",
          "sourceId": "Q049",
          "order": 49,
          "sourceSlide": 24,
          "title": "Les acteurs du V&V utilisent une check-list prenant en compte les critères d'acceptation",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q050",
          "sourceId": "Q050",
          "order": 50,
          "sourceSlide": 24,
          "title": "La check-list de V&V est mise à jour suite à une éventuelle non-conformité",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q051",
          "sourceId": "Q051",
          "order": 51,
          "sourceSlide": 24,
          "title": "Les preuves de relecture sont conservées",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q052",
          "sourceId": "Q052",
          "order": 52,
          "sourceSlide": 24,
          "title": "Le process de V&V est appliqué conformément à ce qui a été défini",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q053",
          "sourceId": "Q053",
          "order": 53,
          "sourceSlide": 24,
          "title": "Un bon de livraison est édité pour chaque livraison et transmis au client pour signature",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q054",
          "sourceId": "Q054",
          "order": 54,
          "sourceSlide": 24,
          "title": "Les bons de livraison contiennent la désignation, la référence et la version des livrables, la date de livraison et la signature du chef de projet ou de son délégataire.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q055",
          "sourceId": "Q055",
          "order": 55,
          "sourceSlide": 24,
          "title": "L'acceptation des livrables est formalisée par un Procès-Verbal d'Acceptation signé par le client, et tout refus ou réserve de livrable est établi sur la base des critères d'acceptation ",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-07",
      "order": 7,
      "title": "Capitalisation",
      "scope": "delivery",
      "sourceSlide": 27,
      "descriptionSlide": 25,
      "raciSlide": 26,
      "description": "Éviter la répétition des erreurs et partager les bonnes pratiques. Réaliser les RETEX techniques et organisationnels pendant le projet et à sa fin ; la fréquence semestrielle est la baseline source. Capitaliser les constats et suivre les actions d’amélioration.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q056",
          "sourceId": "Q056",
          "order": 56,
          "sourceSlide": 27,
          "title": "Un retour d'expérience basé sur la méthode SWOT est réalisé et formalisé par le chef de projet tout au long du projet",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q057",
          "sourceId": "Q057",
          "order": 57,
          "sourceSlide": 27,
          "title": "Un retour d'expérience technique est réalisé et formalisé par l'équipe projet tout au long du projet",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q058",
          "sourceId": "Q058",
          "order": 58,
          "sourceSlide": 27,
          "title": "Les éléments de capitalisation sont partagés avec l'équipe projet",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q059",
          "sourceId": "Q059",
          "order": 59,
          "sourceSlide": 27,
          "title": "Les actions issues des retours d’expérience sont tracées dans le plan canonique et communiquées aux responsables Projet et Expertise concernés.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        }
      ]
    },
    {
      "id": "QT-08",
      "order": 8,
      "title": "Gestion de Configuration",
      "scope": "delivery",
      "sourceSlide": 30,
      "descriptionSlide": 28,
      "raciSlide": 29,
      "description": "Identifier chaque livraison et garantir la cohérence de ses composants. Tracer articles, versions, états et évolutions dans les documents canoniques ; contrôler les changements et effectuer les audits de configuration avant livraison.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q060",
          "sourceId": "Q060",
          "order": 60,
          "sourceSlide": 30,
          "title": "Les articles à gérer en configuration sont identifiés",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q061",
          "sourceId": "Q061",
          "order": 61,
          "sourceSlide": 30,
          "title": "Les informations de configuration associés aux articles sont identifiées",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q062",
          "sourceId": "Q062",
          "order": 62,
          "sourceSlide": 30,
          "title": "Les états de configuration sont enregistrées",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q063",
          "sourceId": "Q063",
          "order": 63,
          "sourceSlide": 30,
          "title": "Les données d'entrée sont gérées en configuration",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-09",
      "order": 9,
      "title": "Gestion Documentaire",
      "scope": "delivery",
      "sourceSlide": 33,
      "descriptionSlide": 31,
      "raciSlide": 32,
      "description": "Maîtriser identification, disponibilité, obsolescence, stockage et archivage. Organiser l’espace documentaire sauvegardé, référencer les documents et leurs versions, partager les modèles actuels et distinguer les enregistrements obsolètes.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q064",
          "sourceId": "Q064",
          "order": 64,
          "sourceSlide": 33,
          "title": "Les modalités de Gestion Documentaire sont définies",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q065",
          "sourceId": "Q065",
          "order": 65,
          "sourceSlide": 33,
          "title": "Un classeur projet électronique existe dans un espace sauvegardé et sécurisé",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q066",
          "sourceId": "Q066",
          "order": 66,
          "sourceSlide": 33,
          "title": "L'arborescence du classeur projet est conforme à l'arborescence projet type sauf spécification particulière",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q067",
          "sourceId": "Q067",
          "order": 67,
          "sourceSlide": 33,
          "title": "Tous les documents produits sur le projet sont référencés via un fichier dédié",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q068",
          "sourceId": "Q068",
          "order": 68,
          "sourceSlide": 33,
          "title": "Les dernières versions des modèles de document sont accessibles par l'équipe projet",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q069",
          "sourceId": "Q069",
          "order": 69,
          "sourceSlide": 33,
          "title": "Les modalités de stockage sont définies et respectées",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q070",
          "sourceId": "Q070",
          "order": 70,
          "sourceSlide": 33,
          "title": "Les modalités d'archivage sont définies et respectées",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-10",
      "order": 10,
      "title": "Sécurité des Personnes",
      "scope": "delivery",
      "sourceSlide": 36,
      "descriptionSlide": 34,
      "raciSlide": 35,
      "description": "Évaluer les risques professionnels et préserver la santé des intervenants. Vérifier le plan de prévention et les consignes applicables sur site client, leurs validations et leur prise de connaissance. Les seuils historiques doivent être confrontés aux règles applicables au contrat, sans devenir une obligation réglementaire inventée.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q071",
          "sourceId": "Q071",
          "order": 71,
          "sourceSlide": 36,
          "title": "Le Plan de Prévention, s’il est nécessaire, existe pour la prestation",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q072",
          "sourceId": "Q072",
          "order": 72,
          "sourceSlide": 36,
          "title": "Le plan de prévention applicable est validé par les responsables habilités ; la preuve de validation et la prise de connaissance par l’équipe sont conservées dans Documents.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q073",
          "sourceId": "Q073",
          "order": 73,
          "sourceSlide": 36,
          "title": "Le Plan de Prévention est connu par les consultants de l'équipe",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q074",
          "sourceId": "Q074",
          "order": 74,
          "sourceSlide": 36,
          "title": "Les consignes de sécurité particulières sont prises en compte (environnement dangereux…)",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q075",
          "sourceId": "Q075",
          "order": 75,
          "sourceSlide": 36,
          "title": "Les consultants de l’équipe ont reçu les formations et habilitations obligatoires",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q076",
          "sourceId": "Q076",
          "order": 76,
          "sourceSlide": 36,
          "title": "Les consultants de l’équipe ont reçu les EPI nécessaires",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q077",
          "sourceId": "Q077",
          "order": 77,
          "sourceSlide": 36,
          "title": "Les consultants ont été formés à leur poste de travail (dont procédures d’urgence du site)",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q078",
          "sourceId": "Q078",
          "order": 78,
          "sourceSlide": 36,
          "title": "Le Plan de Prévention est signé avec les sous-traitants (ou les consignes de sécurité ont bien été cascadées aux sous-traitants)",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-11",
      "order": 11,
      "title": "Sûreté et Sécurité des Données",
      "scope": "delivery",
      "sourceSlide": 39,
      "descriptionSlide": 37,
      "raciSlide": 38,
      "description": "Garantir disponibilité, intégrité et confidentialité. Utiliser les espaces sécurisés approuvés, limiter les accès aux personnes habilitées, protéger documents papier/électroniques et postes ; encadrer les médias amovibles et les échanges selon les règles applicables au projet.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q079",
          "sourceId": "Q079",
          "order": 79,
          "sourceSlide": 39,
          "title": "Les règles de Sécurité de l'Information applicables au projet sont connues et identifiées",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q080",
          "sourceId": "Q080",
          "order": 80,
          "sourceSlide": 39,
          "title": "Si des exigences particulières de protection de l’information s’appliquent au projet, un Dossier Sécurité Information a été produit pour définir les moyens et procédures spécifiques de protection de l’information.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q081",
          "sourceId": "Q081",
          "order": 81,
          "sourceSlide": 39,
          "title": "Le chef de projet est sensibilisé aux règles de Sécurité de l'Information",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q082",
          "sourceId": "Q082",
          "order": 82,
          "sourceSlide": 39,
          "title": "L'équipe projet est sensibilisé aux règles de Sécurité de l'Information",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q083",
          "sourceId": "Q083",
          "order": 83,
          "sourceSlide": 39,
          "title": "Les données du projet sont manipulées et conservées via des moyens adaptés aux règles de Sécurité de l'Information identifiées",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q084",
          "sourceId": "Q084",
          "order": 84,
          "sourceSlide": 39,
          "title": "Les exceptions aux règles de Sécurité de l'Information sont tracées et partagées avec le client",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q085",
          "sourceId": "Q085",
          "order": 85,
          "sourceSlide": 39,
          "title": "Les données du projet sont conservées dans un espace sécurisé approuvé pour l’organisation auditée et le client concerné.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q086",
          "sourceId": "Q086",
          "order": 86,
          "sourceSlide": 39,
          "title": "Les accès aux données du projet sont limités aux membres de l'équipe projet",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q087",
          "sourceId": "Q087",
          "order": 87,
          "sourceSlide": 39,
          "title": "Tous les documents sensibles (papier ou électronique) ne sont accessibles et visibles qu'aux personnes ayant droit (pas de documents papier laissés devant l'imprimante…)",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q088",
          "sourceId": "Q088",
          "order": 88,
          "sourceSlide": 39,
          "title": "Les ordinateurs de l'équipe projet sont verrouillés sur leur bureau",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q089",
          "sourceId": "Q089",
          "order": 89,
          "sourceSlide": 39,
          "title": "Les médias amovibles (disques durs, clés USB…) sont uniquement utilisés pour des échanges de données et non de conservation de celles-ci",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q090",
          "sourceId": "Q090",
          "order": 90,
          "sourceSlide": 39,
          "title": "Les sous-traitants ont accès uniquement aux données concernant leur périmètre d'intervention défini dans le contrat",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-12",
      "order": 12,
      "title": "Gestion des Ressources",
      "scope": "delivery",
      "sourceSlide": 42,
      "descriptionSlide": 40,
      "raciSlide": 41,
      "description": "Disposer des ressources et compétences nécessaires au bon moment. Formaliser OBS, intégration, besoins et niveaux requis, évaluations accessibles, formation et back-up ; anticiper charge et recrutement sur trois mois selon la visibilité. Charge, capacité, disponibilité et compétence restent séparées.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q091",
          "sourceId": "Q091",
          "order": 91,
          "sourceSlide": 42,
          "title": "Les modalités de Gestion des Ressources sont définies (Intégration, Compétences, Back-up)",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q092",
          "sourceId": "Q092",
          "order": 92,
          "sourceSlide": 42,
          "title": "Les rôles et responsabilités de chacun ainsi que l'OBS sont définis et connus",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q093",
          "sourceId": "Q093",
          "order": 93,
          "sourceSlide": 42,
          "title": "Les rôles et responsabilités de chacun ainsi que l'OBS sont conformes à ce qui a été défini",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q094",
          "sourceId": "Q094",
          "order": 94,
          "sourceSlide": 42,
          "title": "Un kit d'intégration des nouveaux arrivants sur projet existe et est utilisé systématiquement",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q095",
          "sourceId": "Q095",
          "order": 95,
          "sourceSlide": 42,
          "title": "Un kit d'intégration des nouveaux arrivants présente à minima le projet, la fiche de poste, les données relatives aux projet, les interlocuteurs",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q096",
          "sourceId": "Q096",
          "order": 96,
          "sourceSlide": 42,
          "title": "Le process d'intégration des nouveaux arrivants est déployé (tous les éléments du kit d'intégration sont balayés)",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q097",
          "sourceId": "Q097",
          "order": 97,
          "sourceSlide": 42,
          "title": "Le kit d'intégration des nouveaux arrivants permet de présenter les éléments du Plan de Prévention",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q098",
          "sourceId": "Q098",
          "order": 98,
          "sourceSlide": 42,
          "title": "Les compétences cibles sont définies dans une Matrice des Compétences",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q099",
          "sourceId": "Q099",
          "order": 99,
          "sourceSlide": 42,
          "title": "Les compétences de l'équipe sont tracées et mises à jour dans la Matrice des Compétences",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q100",
          "sourceId": "Q100",
          "order": 100,
          "sourceSlide": 42,
          "title": "Un plan de formation est déployé suite à analyse de la Matrice des Compétences",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q101",
          "sourceId": "Q101",
          "order": 101,
          "sourceSlide": 42,
          "title": "Les dossiers de compétences de l’équipe sont à jour dans le référentiel Ressources et Compétences autorisé.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q102",
          "sourceId": "Q102",
          "order": 102,
          "sourceSlide": 42,
          "title": "Une gestion des back-up est définie sur le projet en fonction des compétences",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-13",
      "order": 13,
      "title": "Gestion de la Sous-Traitance",
      "scope": "delivery",
      "sourceSlide": 45,
      "descriptionSlide": 43,
      "raciSlide": 44,
      "description": "Maîtriser les prestations sous-traitées et leur performance. Approuver le cahier des charges, cascader les exigences client, organiser lancement/suivi, définir critères d’acceptation et preuves de contrôle, évaluer le fournisseur et suivre les améliorations.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q103",
          "sourceId": "Q103",
          "order": 103,
          "sourceSlide": 45,
          "title": "Un cahier des charges est rédigé et signé par une personne habilitée",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q104",
          "sourceId": "Q104",
          "order": 104,
          "sourceSlide": 45,
          "title": "Les exigences client cascadées vers le sous-traitant sont tracées dans le cahier des charges",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q105",
          "sourceId": "Q105",
          "order": 105,
          "sourceSlide": 45,
          "title": "Les exigences du cahier des charges et contractuelles (ECA) sont tracées dans une Matrice de Traçabilité des Exigences, suivies, et les preuves du respect des exigences sont enregistrées",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q106",
          "sourceId": "Q106",
          "order": 106,
          "sourceSlide": 45,
          "title": "La réunion de lancement avec le sous-traitant est formalisée par un compte rendu identifiant les actions, les responsables associés et les dates objectif de clôture",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q107",
          "sourceId": "Q107",
          "order": 107,
          "sourceSlide": 45,
          "title": "Les réunions de suivi avec le sous-traitant sont formalisées par un compte rendu identifiant les actions, les responsables associés et les dates objectif de clôture",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q108",
          "sourceId": "Q108",
          "order": 108,
          "sourceSlide": 45,
          "title": "La distinction du sous-traitant est visible dans l'équipe projet (badge, bureau, signature mail)",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q109",
          "sourceId": "Q109",
          "order": 109,
          "sourceSlide": 45,
          "title": "La vérification et l'acceptation des livrables produits par le sous-traitant sont formalisées",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q110",
          "sourceId": "Q110",
          "order": 110,
          "sourceSlide": 45,
          "title": "Des indicateurs liés à la performance du sous-traitant sont définis et suivis conformément au cahier des charges et aux ECA",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q111",
          "sourceId": "Q111",
          "order": 111,
          "sourceSlide": 45,
          "title": "Une évaluation de la prestation est réalisée et tracée",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q112",
          "sourceId": "Q112",
          "order": 112,
          "sourceSlide": 45,
          "title": "En cas d'écart, un plan d'actions d'amélioration est tracé et suivi",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q113",
          "sourceId": "Q113",
          "order": 113,
          "sourceSlide": 45,
          "title": "A la fin de la prestation sous-traitée, le bilan de prestation est réalisé",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-14",
      "order": 14,
      "title": "Process X-Shore",
      "scope": "delivery",
      "sourceSlide": 48,
      "descriptionSlide": 46,
      "raciSlide": 47,
      "description": "Maîtriser et mesurer les activités réalisées à distance. Déployer le processus convenu, définir périmètre et critères d’acceptation, traiter NC et insatisfactions, suivre les activités et effectuer les audits internes. Les deux RACI source distinguent réalisation offshore et pilotage nearshore ; les affectations A/R/C/I doivent être explicites dans le projet.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q114",
          "sourceId": "Q114",
          "order": 114,
          "sourceSlide": 48,
          "title": "Une ressource dédiée à la gestion du process X-Shore est identifiée sur le projet",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q115",
          "sourceId": "Q115",
          "order": 115,
          "sourceSlide": 48,
          "title": "Les besoins de l’organisation sont formalisés, tracés dans le périmètre de travaux et transmis aux équipes de réalisation à distance concernées.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q116",
          "sourceId": "Q116",
          "order": 116,
          "sourceSlide": 48,
          "title": "Les critères d'acceptation sont définis et tracés dans les Statement of Work ou Fiches de Travaux",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q117",
          "sourceId": "Q117",
          "order": 117,
          "sourceSlide": 48,
          "title": "La réunion de lancement avec les équipes X-Shore est formalisée par un compte rendu identifiant les actions, les responsables associés, les dates objectif de clôture, les inputs et la charge",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q118",
          "sourceId": "Q118",
          "order": 118,
          "sourceSlide": 48,
          "title": "Les réunions de suivi avec les équipes X-Shore sont formalisées par un compte rendu identifiant les actions, les responsables associés, les dates objectif de clôture, les inputs, l'impact sur la modification des inputs, la charge et l'état d'avancement des livrables",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q119",
          "sourceId": "Q119",
          "order": 119,
          "sourceSlide": 48,
          "title": "Le planning de l'activité X-Shore est géré et suivi",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q120",
          "sourceId": "Q120",
          "order": 120,
          "sourceSlide": 48,
          "title": "La vérification et la validation des livrables produits par les équipes X-Shore sont formalisées",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q121",
          "sourceId": "Q121",
          "order": 121,
          "sourceSlide": 48,
          "title": "Les indicateurs de suivi de l'activité X-Shore sont suivis",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q122",
          "sourceId": "Q122",
          "order": 122,
          "sourceSlide": 48,
          "title": "En cas de non atteinte des objectifs, un plan d'actions d'amélioration est tracé et suivi",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q123",
          "sourceId": "Q123",
          "order": 123,
          "sourceSlide": 48,
          "title": "Les risques de l'activité X-Shore sont identifiés, tracés et suivis",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q124",
          "sourceId": "Q124",
          "order": 124,
          "sourceSlide": 48,
          "title": "La capitalisation de l'activité X-Shore est réalisée tout au long du projet (check-list, manuel d'utilisateur et note technique)",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-15",
      "order": 15,
      "title": "Process Transnat",
      "scope": "delivery",
      "sourceSlide": 51,
      "descriptionSlide": 49,
      "raciSlide": 50,
      "description": "Assurer un pilotage harmonisé entre entités et un engagement cohérent. Conserver les accords de coopération approuvés, un responsable projet et commercial coordonnant l’ensemble, les responsables techniques/ressources par entité, un PMP unique et les outils partagés de planning, compétences et livrables.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q125",
          "sourceId": "Q125",
          "order": 125,
          "sourceSlide": 51,
          "title": "Le process de Gestion du projet Transnat est défini dans un PMP unique",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q126",
          "sourceId": "Q126",
          "order": 126,
          "sourceSlide": 51,
          "title": "Un chef de projet coordonnant l’ensemble des livrables et un responsable commercial sont identifiés pour le projet transnational.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q127",
          "sourceId": "Q127",
          "order": 127,
          "sourceSlide": 51,
          "title": "Un encadrant technique (PL) est identifié pour chaque entité",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q128",
          "sourceId": "Q128",
          "order": 128,
          "sourceSlide": 51,
          "title": "Un responsable de ressources est identifié pour chaque entité",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q129",
          "sourceId": "Q129",
          "order": 129,
          "sourceSlide": 51,
          "title": "Les outils de gestion du projet (planning, gestion des ressources, gestion des livrables...) sont déployés sur un espace partagé",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q130",
          "sourceId": "Q130",
          "order": 130,
          "sourceSlide": 51,
          "title": "Le type d'engagement est clairement défini au cours de la réunion de lancement",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q131",
          "sourceId": "Q131",
          "order": 131,
          "sourceSlide": 51,
          "title": "Les accords de coopération entre les entités concernées sont disponibles, datés et approuvés par les personnes habilitées.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q132",
          "sourceId": "Q132",
          "order": 132,
          "sourceSlide": 51,
          "title": "Les réunions internes (COPIL Transnat) entre les acteurs de chaque entité impliquée sont réalisées conformément à ce qui a été défini",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-16",
      "order": 16,
      "title": "Gestion des Non-Conformités",
      "scope": "delivery",
      "sourceSlide": 54,
      "descriptionSlide": 52,
      "raciSlide": 53,
      "description": "Traiter les écarts, supprimer leurs causes et limiter leurs effets. Détecter les NC depuis les contrôles, analyser les causes, suivre confinement/correction/prévention dans les actions canoniques, mesurer l’efficacité et les coûts ; clôturer uniquement après traitement efficace.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q133",
          "sourceId": "Q133",
          "order": 133,
          "sourceSlide": 54,
          "title": "Les non-conformités sont détectées à partir du document de suivi des livrables",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q134",
          "sourceId": "Q134",
          "order": 134,
          "sourceSlide": 54,
          "title": "Les non-conformités sont tracées et suivies dans un tableau récapitulatif dédié",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q135",
          "sourceId": "Q135",
          "order": 135,
          "sourceSlide": 54,
          "title": "Une analyse des causes a été réalisée et tracée suite à non-conformités majeures",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q136",
          "sourceId": "Q136",
          "order": 136,
          "sourceSlide": 54,
          "title": "Des actions curatives, correctives et préventives ont été mises en place et tracées suite à non-conformités majeures",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q137",
          "sourceId": "Q137",
          "order": 137,
          "sourceSlide": 54,
          "title": "L'efficacité des actions curatives/correctives/préventives est mesurée et tracée",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q138",
          "sourceId": "Q138",
          "order": 138,
          "sourceSlide": 54,
          "title": "Les coûts des non-conformités sont estimés",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q139",
          "sourceId": "Q139",
          "order": 139,
          "sourceSlide": 54,
          "title": "La Fiche de Non-Conformité a été clôturée uniquement après un traitement efficace des actions curatives, correctives et préventives ",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-17",
      "order": 17,
      "title": "Gestion des Insatisfactions",
      "scope": "delivery",
      "sourceSlide": 57,
      "descriptionSlide": 55,
      "raciSlide": 56,
      "description": "Mesurer la satisfaction sans score inventé et retrouver un état satisfaisant après plainte. Conserver retour client, analyse causale, actions, communication et efficacité. Baselines internes source : enquête trimestrielle, ouverture sous trois jours, sécurisation sous cinq jours ; les délais du tenant/contrat priment et ne sont pas présentés comme obligations ISO.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q140",
          "sourceId": "Q140",
          "order": 140,
          "sourceSlide": 57,
          "title": "La satisfaction client est évaluée à la fréquence gouvernée du projet ; la baseline source est trimestrielle.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q141",
          "sourceId": "Q141",
          "order": 141,
          "sourceSlide": 57,
          "title": "Une NC canonique est ouverte après communication de l’insatisfaction client dans le délai gouverné ; la baseline source est de 3 jours.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q142",
          "sourceId": "Q142",
          "order": 142,
          "sourceSlide": 57,
          "title": "Les actions curatives sont mises en place et tracées dans le délai gouverné après l’insatisfaction ; la baseline source est de 5 jours.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q143",
          "sourceId": "Q143",
          "order": 143,
          "sourceSlide": 57,
          "title": "Une analyse des causes a été réalisée et tracée suite à insatisfaction",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q144",
          "sourceId": "Q144",
          "order": 144,
          "sourceSlide": 57,
          "title": "Des actions correctives et préventives ont été mises en place et tracées suite à insatisfaction",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q145",
          "sourceId": "Q145",
          "order": 145,
          "sourceSlide": 57,
          "title": "La Fiche d'Insatisfaction comprenant l'analyse causale et le plan d'action est communiquée au client",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q146",
          "sourceId": "Q146",
          "order": 146,
          "sourceSlide": 57,
          "title": "L'efficacité des actions curatives/correctives/préventives est mesurée et tracée",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q147",
          "sourceId": "Q147",
          "order": 147,
          "sourceSlide": 57,
          "title": "Les coûts des insatisfactions sont estimés",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q148",
          "sourceId": "Q148",
          "order": 148,
          "sourceSlide": 57,
          "title": "La NC issue d’une insatisfaction est clôturée par un validateur Qualité autorisé, après efficacité vérifiée et retour documenté à la satisfaction client.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        }
      ]
    },
    {
      "id": "QT-18",
      "order": 18,
      "title": "Plan de Management Projet",
      "scope": "delivery",
      "sourceSlide": 60,
      "descriptionSlide": 58,
      "raciSlide": 59,
      "description": "Définir organisation, ressources et pratiques du projet. Consolider OBS/RACI, WBS, exigences, risques, réunions, livrables, critères de validation, planning et KPI dans le PMP ; faire approuver par les personnes habilitées, communiquer la version signée et tracer tout nouveau cycle de révision.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q149",
          "sourceId": "Q149",
          "order": 149,
          "sourceSlide": 60,
          "title": "Si spécifié, un PMP ou équivalent (ex: PAQ) est rédigé sur le projet",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q150",
          "sourceId": "Q150",
          "order": 150,
          "sourceSlide": 60,
          "title": "Les process spécifiques au projet sont définis",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q151",
          "sourceId": "Q151",
          "order": 151,
          "sourceSlide": 60,
          "title": "Le PMP est disponible pour l'équipe projet",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q152",
          "sourceId": "Q152",
          "order": 152,
          "sourceSlide": 60,
          "title": "Le PMP est mis à jour conformément à ce qui a été défini",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-19",
      "order": 19,
      "title": "Revue d’Opportunité",
      "scope": "avv",
      "sourceSlide": 63,
      "descriptionSlide": 61,
      "raciSlide": 62,
      "description": "Vérifier l’intérêt et la capacité de répondre. Analyser l’appel d’offres, les attentes et chances de gain, la SWOT et la disponibilité de l’équipe ; conserver la décision de qualification AO et le modèle d’engagement, distincts du Gate 2 de construction de l’offre.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q153",
          "sourceId": "Q153",
          "order": 153,
          "sourceSlide": 63,
          "title": "L’appel d’offres est analysé avant la qualification AO pour identifier exigences, attendus, positionnement de l’organisation et chances de gain.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q154",
          "sourceId": "Q154",
          "order": 154,
          "sourceSlide": 63,
          "title": "L'intérêt et la capacité de répondre ont été analysé (analyse SWOT réalisée)",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q155",
          "sourceId": "Q155",
          "order": 155,
          "sourceSlide": 63,
          "title": "L’équipe de réponse et sa disponibilité sont identifiées lors de la qualification AO.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q156",
          "sourceId": "Q156",
          "order": 156,
          "sourceSlide": 63,
          "title": "Le modèle de réalisation et le type d’engagement du projet cible sont définis et validés.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q157",
          "sourceId": "Q157",
          "order": 157,
          "sourceSlide": 63,
          "title": "L’intérêt de l’opportunité est examiné lors de la qualification AO et la décision est conservée.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        }
      ]
    },
    {
      "id": "QT-20",
      "order": 20,
      "title": "Pilotage de la Réponse",
      "scope": "avv",
      "sourceSlide": 66,
      "descriptionSlide": 64,
      "raciSlide": 65,
      "description": "Organiser une réponse efficace dans les délais. Partager enjeux, stratégie et fil rouge au lancement, attribuer livrables et responsabilités, planifier relectures et revues d’engagement gouvernées, suivre l’avancement et préparer la soutenance. Gate 2 NOGO conduit à l’abandon interne, pas à un refus client.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q158",
          "sourceId": "Q158",
          "order": 158,
          "sourceSlide": 66,
          "title": "Une réunion de lancement de la réponse est organisée (grosse RAO > 1 semaine)",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q159",
          "sourceId": "Q159",
          "order": 159,
          "sourceSlide": 66,
          "title": "Le projet de réponse est planifié, avec les R&R et livrables de chacun précisés (grosse RAO > 1 semaine)",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q160",
          "sourceId": "Q160",
          "order": 160,
          "sourceSlide": 66,
          "title": "Identifier et partager très tôt avec les contributeurs, le plan et le planning de la réponse ainsi que les modèles de documents à utiliser",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q161",
          "sourceId": "Q161",
          "order": 161,
          "sourceSlide": 66,
          "title": "Le processus de réponse est anticipé, et démarre dès la connaissance du besoin",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q162",
          "sourceId": "Q162",
          "order": 162,
          "sourceSlide": 66,
          "title": "La complexité d’un projet de transformation est analysée et prise en compte dans son organisation et son niveau de pilotage, si applicable.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q163",
          "sourceId": "Q163",
          "order": 163,
          "sourceSlide": 66,
          "title": "Le kick off de réponse est porté par une stratégie de réponse et le fil rouge de la réponse (pour se différencier) et des points d'avancement sont planifiés",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q164",
          "sourceId": "Q164",
          "order": 164,
          "sourceSlide": 66,
          "title": "Le Gate 2 GO / NOGO de construction de l’offre intervient suffisamment avant son envoi pour permettre les corrections ou une révision du chiffrage.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q165",
          "sourceId": "Q165",
          "order": 165,
          "sourceSlide": 66,
          "title": "Les revues d’engagement et arbitrages nécessaires sont planifiés selon les seuils financiers et risques gouvernés de l’organisation.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q166",
          "sourceId": "Q166",
          "order": 166,
          "sourceSlide": 66,
          "title": "La soutenance a été préparée, formalisée et sa réalisation a fait l'objet d'un compte-rendu",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-21",
      "order": 21,
      "title": "Revue de Contrat",
      "scope": "avv",
      "sourceSlide": 69,
      "descriptionSlide": 67,
      "raciSlide": 68,
      "description": "Identifier et analyser le référentiel contractuel. Vérifier documents applicables, primauté, exigences, impacts, risques, pénalités et garanties ; utiliser la revue de contrat canonique et faire valider par les personnes habilitées.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q167",
          "sourceId": "Q167",
          "order": 167,
          "sourceSlide": 69,
          "title": "Les documents contractuels et légaux applicables au projet cible, leur primauté, les dates d'application et conditions de renouvellement ont été identifiés et sont disponibles",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q168",
          "sourceId": "Q168",
          "order": 168,
          "sourceSlide": 69,
          "title": "Les pénalités, garanties et responsabilités contractuelles de l’organisation sont identifiées et prises en compte dans les risques du projet cible.",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "ADAPTEE"
        },
        {
          "id": "QT-Q169",
          "sourceId": "Q169",
          "order": 169,
          "sourceSlide": 69,
          "title": "La revue de contrat a été réalisée et validée par les personnes habilitées",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    },
    {
      "id": "QT-22",
      "order": 22,
      "title": "Revue de Proposition",
      "scope": "avv",
      "sourceSlide": 72,
      "descriptionSlide": 70,
      "raciSlide": 71,
      "description": "Vérifier complétude et pertinence de la proposition face aux attentes client. Prévoir relectures et itérations, expliciter sous-traitance et autorisations, intégrer risques, moyens, ressources et pilotage dans le chiffrage ; conserver la revue formalisée sans exposer automatiquement les informations internes.",
      "raciRoles": [
        "A",
        "R",
        "C",
        "I"
      ],
      "questions": [
        {
          "id": "QT-Q170",
          "sourceId": "Q170",
          "order": 170,
          "sourceSlide": 72,
          "title": "Du temps a été réservé pour relire le dossier de réponse et permettre de réaliser des itérations",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q171",
          "sourceId": "Q171",
          "order": 171,
          "sourceSlide": 72,
          "title": "La solution proposée répond aux enjeux, besoins et attentes priorisés du client (techniques, financiers, contractuels, ...)",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q172",
          "sourceId": "Q172",
          "order": 172,
          "sourceSlide": 72,
          "title": "La complétude du dossier de réponse a été vérifiée",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q173",
          "sourceId": "Q173",
          "order": 173,
          "sourceSlide": 72,
          "title": "Les activités sous-traitées sont clairement établies, avec autorisation préalable du client si nécessaire",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q174",
          "sourceId": "Q174",
          "order": 174,
          "sourceSlide": 72,
          "title": "L'offre financière se base sur les risques, les investissements, les locaux, les ressources et le pilotage à mettre en œuvre",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        },
        {
          "id": "QT-Q175",
          "sourceId": "Q175",
          "order": 175,
          "sourceSlide": 72,
          "title": "La revue de proposition a été réalisée et documentée",
          "weight": 1,
          "mandatory": true,
          "critical": false,
          "sourceDecision": "REPRISE"
        }
      ]
    }
  ]
} as const;

