UPDATE $user SET avatarTask = NONE, appearanceChanged = time::now(), bodyColours = $colours RETURN VALUE id;
