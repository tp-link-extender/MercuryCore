(SELECT VALUE count() FROM notification WHERE out = $user GROUP ALL)[0] ?? 0;
