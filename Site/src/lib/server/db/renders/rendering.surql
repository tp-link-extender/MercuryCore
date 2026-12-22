UPDATE $render SET status = "Rendering", expires = IF type = "Place" { created + 10m }
WHERE status = "Pending" AND (expires IS NONE OR expires > time::now());
