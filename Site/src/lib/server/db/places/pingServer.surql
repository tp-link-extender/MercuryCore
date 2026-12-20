UPDATE place SET serverPing = time::unix() WHERE !deleted AND runtimeTicket = $ticket;
