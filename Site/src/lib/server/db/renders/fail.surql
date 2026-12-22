UPDATE $render SET status = "Error", downloadHash = NONE, expires = NONE
WHERE status IN ["Pending", "Rendering"];
