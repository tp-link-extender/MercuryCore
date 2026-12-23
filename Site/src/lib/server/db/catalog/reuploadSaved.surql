BEGIN TRANSACTION;
# A review page loaded before the files were replaced can hold the token from when the reupload started
UPDATE $asset SET reviewToken = rand::id();
UPDATE $asset<-imageAsset<-asset SET reviewToken = rand::id();
# A render which started earlier shows the previous image, and would stop a new one from being requested
UPDATE render SET status = "Error", downloadHash = NONE, expires = NONE
	WHERE relativeId = record::id($asset) AND type = "Clothing" AND status IN ["Pending", "Rendering"];
COMMIT TRANSACTION;
