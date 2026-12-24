SELECT type, count() AS count FROM notification WHERE out = $user GROUP BY type;
