UPDATE $notifications SET read = true WHERE out = $user AND !read;
