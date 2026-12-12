-- Versioned source for the future organization-scoped QMS adapter.
-- Asset generated from src/lib/hr/hrAuditReference.ts and checked by the RH tests.
-- The catalog contains reference codes, never an audit run or tenant row IDs.
BEGIN;
SET LOCAL ROLE postgres;

CREATE FUNCTION p6one_delivery.hr_audit_template_v1()
RETURNS jsonb
LANGUAGE sql IMMUTABLE STRICT SECURITY INVOKER
SET search_path = pg_catalog
AS $function$
  SELECT $template_v1$
{
  "id": "P6ONE_HR_AUDIT",
  "version": 1,
  "partialWeight": 0.5,
  "conformThreshold": 80,
  "partialThreshold": 65,
  "themes": [
    {"code":"organisation","name":"Organisation et anticipation des besoins","name_en":"Organisation and workforce planning","display_order":1},
    {"code":"recruitment","name":"Recrutement et sélection","name_en":"Recruitment and selection","display_order":2},
    {"code":"contracts","name":"Contrats et administration RH","name_en":"Contracts and HR administration","display_order":3},
    {"code":"onboarding","name":"Intégration et période d’essai","name_en":"Onboarding and probation","display_order":4},
    {"code":"staffing","name":"Staffing, capacité et continuité","name_en":"Staffing, capacity and continuity","display_order":5},
    {"code":"time","name":"Temps, absences et pilotage","name_en":"Time, absence and oversight","display_order":6},
    {"code":"skills","name":"Compétences, formation et GPEC","name_en":"Skills, training and strategic workforce planning","display_order":7},
    {"code":"offboarding","name":"Offboarding et amélioration continue","name_en":"Offboarding and continuous improvement","display_order":8}
  ],
  "questions": [
    {"code":"RH-A01","theme_code":"organisation","question_order":1,"question_text":"Le processus RH est-il défini et maîtrisé ?","conformity_criteria":"Processus formalisé, responsabilités, gouvernance et interfaces intermodules identifiées.","evidence_examples":"Cartographie, synoptique RH, RACI, processus.","weight":1,"mandatory":true},
    {"code":"RH-A02","theme_code":"organisation","question_order":2,"question_text":"Les besoins en ressources sont-ils anticipés ?","conformity_criteria":"Adéquation entre effectifs, activité et prévisions.","evidence_examples":"Plan de charge, budget, forecast, revue de capacité.","weight":1,"mandatory":true},
    {"code":"RH-A03","theme_code":"organisation","question_order":3,"question_text":"Les métiers et responsabilités sont-ils définis ?","conformity_criteria":"Missions, responsabilités et compétences attendues documentées et actualisées.","evidence_examples":"Fiches de poste, organigramme, référentiel métiers.","weight":1,"mandatory":true},
    {"code":"RH-A04","theme_code":"organisation","question_order":4,"question_text":"Les risques et opportunités RH sont-ils identifiés ?","conformity_criteria":"Evaluation, responsables et mesures de maîtrise.","evidence_examples":"Registre des risques, plans d'action, revues.","weight":1,"mandatory":true},
    {"code":"RH-A05","theme_code":"organisation","question_order":5,"question_text":"Les besoins de recrutement sont-ils justifiés et validés ?","conformity_criteria":"Besoin documenté, financement et validation appropriée.","evidence_examples":"Demande de recrutement, budget, historique de validation.","weight":1,"mandatory":true},
    {"code":"RH-A06","theme_code":"recruitment","question_order":6,"question_text":"Les critères de sélection sont-ils définis ?","conformity_criteria":"Critères professionnels objectifs et adaptés au poste.","evidence_examples":"Fiche de poste, grille d'évaluation.","weight":1,"mandatory":true},
    {"code":"RH-A07","theme_code":"recruitment","question_order":7,"question_text":"Les candidatures sont-elles correctement suivies ?","conformity_criteria":"Traçabilité des étapes, responsables et décisions.","evidence_examples":"Registre candidats, Kanban, historique.","weight":1,"mandatory":true},
    {"code":"RH-A08","theme_code":"recruitment","question_order":8,"question_text":"Les compétences des candidats sont-elles évaluées ?","conformity_criteria":"Comparaison documentée entre exigences et capacités.","evidence_examples":"Tests, entretiens, évaluations professionnelles.","weight":1,"mandatory":true},
    {"code":"RH-A09","theme_code":"recruitment","question_order":9,"question_text":"Les décisions de recrutement sont-elles maîtrisées ?","conformity_criteria":"Décision motivée, validée et traçable.","evidence_examples":"Comptes rendus, décision finale, audit.","weight":1,"mandatory":true},
    {"code":"RH-A10","theme_code":"recruitment","question_order":10,"question_text":"L'embauche est-elle correctement préparée ?","conformity_criteria":"Conditions d'embauche et date d'arrivée confirmées.","evidence_examples":"Proposition acceptée, dossier d'embauche.","weight":1,"mandatory":true},
    {"code":"RH-A11","theme_code":"contracts","question_order":11,"question_text":"Les conditions contractuelles sont-elles maîtrisées ?","conformity_criteria":"Type, durée, dates et conditions correctement enregistrés.","evidence_examples":"Contrat ou référence contractuelle autorisée.","weight":1,"mandatory":true},
    {"code":"RH-A12","theme_code":"contracts","question_order":12,"question_text":"Les conditions de travail sont-elles définies ?","conformity_criteria":"Horaires, quotité, calendrier et régime applicables.","evidence_examples":"Fiche contrat, rythme de travail, calendrier.","weight":1,"mandatory":true},
    {"code":"RH-A13","theme_code":"contracts","question_order":13,"question_text":"Les avenants sont-ils maîtrisés ?","conformity_criteria":"Validation, date d'effet et conservation de l'historique.","evidence_examples":"Avenants, historique des modifications.","weight":1,"mandatory":true},
    {"code":"RH-A14","theme_code":"contracts","question_order":14,"question_text":"Les échéances contractuelles sont-elles suivies ?","conformity_criteria":"Alertes, renouvellements et décisions anticipés.","evidence_examples":"Registre des échéances, décisions, alertes.","weight":1,"mandatory":true},
    {"code":"RH-A15","theme_code":"contracts","question_order":15,"question_text":"Les données personnelles sont-elles protégées ?","conformity_criteria":"Accès limités, confidentialité et conservation maîtrisée.","evidence_examples":"Matrice des droits, journaux d'accès, règles de conservation.","weight":1,"mandatory":true},
    {"code":"RH-A16","theme_code":"onboarding","question_order":16,"question_text":"L'arrivée du collaborateur est-elle préparée ?","conformity_criteria":"Moyens, accès et responsabilités définis avant l'arrivée.","evidence_examples":"Checklist de pré-onboarding, tâches préparatoires.","weight":1,"mandatory":true},
    {"code":"RH-A17","theme_code":"onboarding","question_order":17,"question_text":"Un plan d'intégration est-il établi ?","conformity_criteria":"Etapes, responsables, échéances et objectifs définis.","evidence_examples":"Matrice onboarding, planning d'intégration.","weight":1,"mandatory":true},
    {"code":"RH-A18","theme_code":"onboarding","question_order":18,"question_text":"L'accompagnement et le tutorat sont-ils organisés ?","conformity_criteria":"Tuteur identifié et connaissances attendues suivies.","evidence_examples":"Plan tutorat, évaluations, bilans.","weight":1,"mandatory":true},
    {"code":"RH-A19","theme_code":"onboarding","question_order":19,"question_text":"Les collaborateurs sont-ils sensibilisés aux exigences qualité ?","conformity_criteria":"Compréhension des procédures, responsabilités et impacts métier.","evidence_examples":"Supports d'accueil, comptes rendus, sensibilisations.","weight":1,"mandatory":true},
    {"code":"RH-A20","theme_code":"onboarding","question_order":20,"question_text":"L'intégration et la période d'essai sont-elles évaluées ?","conformity_criteria":"Bilan, écarts, décisions et actions documentés.","evidence_examples":"Evaluation, bilan d'intégration, décision.","weight":1,"mandatory":true},
    {"code":"RH-A21","theme_code":"staffing","question_order":21,"question_text":"Les capacités disponibles sont-elles connues ?","conformity_criteria":"Capacité calculée à partir de données fiables et datées.","evidence_examples":"Contrats, calendriers, plan de charge.","weight":1,"mandatory":true},
    {"code":"RH-A22","theme_code":"staffing","question_order":22,"question_text":"Les affectations répondent-elles aux besoins métier ?","conformity_criteria":"Compatibilité des compétences, qualifications et disponibilités.","evidence_examples":"Besoin, matrice de compatibilité, affectation.","weight":1,"mandatory":true},
    {"code":"RH-A23","theme_code":"staffing","question_order":23,"question_text":"Les surcharges et sous-charges sont-elles maîtrisées ?","conformity_criteria":"Ecarts détectés, analysés et traités.","evidence_examples":"Graphiques, alertes, arbitrages.","weight":1,"mandatory":true},
    {"code":"RH-A24","theme_code":"staffing","question_order":24,"question_text":"Les remplacements sont-ils anticipés ?","conformity_criteria":"Backups adaptés et continuité opérationnelle maîtrisée.","evidence_examples":"Matrice de polyvalence, planning, backups.","weight":1,"mandatory":true},
    {"code":"RH-A25","theme_code":"staffing","question_order":25,"question_text":"Les besoins futurs sont-ils régulièrement réévalués ?","conformity_criteria":"Prévisions actualisées selon l'évolution de l'activité.","evidence_examples":"Forecast, scénarios, revue de charge.","weight":1,"mandatory":true},
    {"code":"RH-A26","theme_code":"time","question_order":26,"question_text":"Les temps de travail sont-ils correctement enregistrés ?","conformity_criteria":"Activités imputées et données traçables.","evidence_examples":"Feuilles de temps, pointages.","weight":1,"mandatory":true},
    {"code":"RH-A27","theme_code":"time","question_order":27,"question_text":"Les validations sont-elles maîtrisées ?","conformity_criteria":"Responsabilités définies, approbations et corrections tracées.","evidence_examples":"Historique des validations, journaux d'audit.","weight":1,"mandatory":true},
    {"code":"RH-A28","theme_code":"time","question_order":28,"question_text":"Les absences et disponibilités sont-elles suivies ?","conformity_criteria":"Demandes, décisions et conséquences opérationnelles maîtrisées.","evidence_examples":"Registre des absences, calendrier.","weight":1,"mandatory":true},
    {"code":"RH-A29","theme_code":"time","question_order":29,"question_text":"Les compteurs de congés et RTT sont-ils fiables ?","conformity_criteria":"Règles applicables, acquisitions et consommations cohérentes.","evidence_examples":"Compteurs, historique, paramètres.","weight":1,"mandatory":true},
    {"code":"RH-A30","theme_code":"time","question_order":30,"question_text":"Les indicateurs RH font-ils l'objet d'un pilotage ?","conformity_criteria":"KPI définis, analysés et utilisés pour décider.","evidence_examples":"Tableaux de bord, comptes rendus de revue, actions.","weight":1,"mandatory":true},
    {"code":"RH-A31","theme_code":"skills","question_order":31,"question_text":"Les compétences nécessaires sont-elles identifiées ?","conformity_criteria":"Niveaux attendus définis par métier, activité ou projet.","evidence_examples":"Référentiel, fiches de poste, exigences Projet.","weight":1,"mandatory":true},
    {"code":"RH-A32","theme_code":"skills","question_order":32,"question_text":"Les compétences acquises sont-elles évaluées et validées ?","conformity_criteria":"Evaluation objective et validation traçable.","evidence_examples":"Matrices, radars, évaluations, validations.","weight":1,"mandatory":true},
    {"code":"RH-A33","theme_code":"skills","question_order":33,"question_text":"Les qualifications critiques sont-elles suivies ?","conformity_criteria":"Validité, renouvellement et restrictions maîtrisés.","evidence_examples":"Habilitations, certificats, alertes.","weight":1,"mandatory":true},
    {"code":"RH-A34","theme_code":"skills","question_order":34,"question_text":"Les écarts donnent-ils lieu à des actions efficaces ?","conformity_criteria":"Actions de formation ou développement, avec mesure de l'efficacité.","evidence_examples":"Plan de formation, tutorat, réévaluation, bilan d'efficacité.","weight":1,"mandatory":true},
    {"code":"RH-A35","theme_code":"skills","question_order":35,"question_text":"Le développement professionnel est-il organisé ?","conformity_criteria":"Entretiens, objectifs, GPEC et mobilité suivis.","evidence_examples":"Entretiens, objectifs, plans individuels.","weight":1,"mandatory":true},
    {"code":"RH-A36","theme_code":"offboarding","question_order":36,"question_text":"Les départs sont-ils anticipés ?","conformity_criteria":"Impacts opérationnels identifiés et remplacement préparé.","evidence_examples":"Plan de départ, prévisions, besoins de remplacement.","weight":1,"mandatory":true},
    {"code":"RH-A37","theme_code":"offboarding","question_order":37,"question_text":"Le transfert des connaissances est-il maîtrisé ?","conformity_criteria":"Activités, connaissances et responsabilités transférées.","evidence_examples":"Plan de passation, documentation, suivi du transfert.","weight":1,"mandatory":true},
    {"code":"RH-A38","theme_code":"offboarding","question_order":38,"question_text":"La clôture du dossier collaborateur est-elle maîtrisée ?","conformity_criteria":"Obligations, restitution et retrait des accès suivis.","evidence_examples":"Checklist offboarding, audit des accès.","weight":1,"mandatory":true},
    {"code":"RH-A39","theme_code":"offboarding","question_order":39,"question_text":"Les écarts RH font-ils l'objet d'actions correctives ?","conformity_criteria":"Causes analysées, actions suivies et efficacité vérifiée.","evidence_examples":"Non-conformités, CAPA, preuves d'efficacité.","weight":1,"mandatory":true},
    {"code":"RH-A40","theme_code":"offboarding","question_order":40,"question_text":"Le processus RH est-il régulièrement amélioré ?","conformity_criteria":"Résultats des audits et risques examinés par les responsables.","evidence_examples":"Revue de processus, plans d'amélioration.","weight":1,"mandatory":true}
  ]
}
$template_v1$::jsonb;
$function$;

REVOKE ALL ON FUNCTION p6one_delivery.hr_audit_template_v1()
  FROM PUBLIC, anon, authenticated, service_role;
COMMIT;
