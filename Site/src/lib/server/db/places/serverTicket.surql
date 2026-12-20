UPDATE $place SET runtimeTicket = rand::id(32) WHERE !deleted RETURN VALUE runtimeTicket;
