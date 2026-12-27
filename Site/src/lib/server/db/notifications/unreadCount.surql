(SELECT VALUE count() FROM notification WHERE out = $user AND read = false AND fn::userVisible(in, true) GROUP ALL)[0] ?? 0;
