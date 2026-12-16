# Online or playing, which is every user whose computed status isn't offline
count(SELECT 1 FROM user WHERE status != "Offline");
