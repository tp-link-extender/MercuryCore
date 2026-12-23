UPDATE notification SET read = true WHERE out = $user AND !read;
