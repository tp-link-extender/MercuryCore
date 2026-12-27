SELECT type, count() AS count FROM notification WHERE out = $user AND fn::userVisible(in, true) GROUP BY type;
