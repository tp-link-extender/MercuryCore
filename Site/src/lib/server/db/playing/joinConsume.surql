UPDATE $playing SET joined = time::now()
	WHERE claimed IS NOT NONE AND joined IS NONE AND created > time::now() - 1h
	RETURN VALUE id;
