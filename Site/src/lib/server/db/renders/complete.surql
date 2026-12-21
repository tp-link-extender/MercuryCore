UPDATE $render MERGE {
	status: "Completed",
	completed: time::now(),
} WHERE status IN ["Pending", "Rendering"];
