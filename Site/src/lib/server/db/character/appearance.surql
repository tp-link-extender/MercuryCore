SELECT record::id(out) AS asset, time::millis(time) AS equipped FROM $user->wearing ORDER BY equipped ASC;
SELECT record::id(out) AS asset, time::millis(latest) AS equipped
FROM (SELECT out, time::max(time) AS latest FROM $user->recentlyWorn GROUP BY out);
