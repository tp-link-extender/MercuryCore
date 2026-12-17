(SELECT VALUE count() FROM notification WHERE out = $user AND read = false GROUP ALL)[0] ?? 0;
