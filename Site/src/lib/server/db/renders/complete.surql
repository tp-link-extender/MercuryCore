UPDATE $render SET status = "Completed", completed = time::now(), downloadHash = NONE, expires = NONE
WHERE type != "Place" AND status IN ["Pending", "Rendering"];
