SELECT VALUE thumbnail FROM $outfit WHERE owner = $user AND time::millis(updated) = $version;
