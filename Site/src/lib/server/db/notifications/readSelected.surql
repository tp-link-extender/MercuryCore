UPDATE $notifications SET read = $read WHERE out = $user AND read != $read;
