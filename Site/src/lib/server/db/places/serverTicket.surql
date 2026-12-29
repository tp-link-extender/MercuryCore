UPDATE $place SET runtimeTicket = rand::id(32), storeLaunch = $launch ?? NONE WHERE !deleted RETURN VALUE runtimeTicket;
