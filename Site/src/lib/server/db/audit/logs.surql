SELECT
	action,
	created,
	note,
	(
		SELECT
			status,
			username
		FROM $parent.user
		WHERE fn::userVisible(id, true)
	)[0] AS user
FROM auditLog
ORDER BY created DESC
LIMIT 500;
