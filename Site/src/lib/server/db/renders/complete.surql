UPDATE $render SET status = "Completed", completed = time::now()
WHERE type != "Place" AND status IN ["Pending", "Rendering"];
