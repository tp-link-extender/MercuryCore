SELECT record::id(id) AS id, username FROM $user WHERE !(<-moderation[WHERE active = true]);
