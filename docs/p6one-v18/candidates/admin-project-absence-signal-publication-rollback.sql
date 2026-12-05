-- Roll back the public consumer first. Retain the immutable history so a later
-- reinstallation cannot issue a different outcome for an already released month.
BEGIN;
SET LOCAL search_path=pg_catalog;
DROP FUNCTION p6one_project_capacity_private.project_absence_published(uuid,uuid,date);
DROP FUNCTION p6one_project_capacity_private.publish_demo_project_absences(uuid,date,uuid[]);
DROP FUNCTION p6one_project_capacity_private.publish_project_absences(uuid,date);
COMMIT;
