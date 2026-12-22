UPDATE $render SET status = "Rendering", expires = IF type = "Place" { created + 10m } ELSE { expires }
WHERE status = "Pending" AND (expires IS NONE OR expires > time::now());
