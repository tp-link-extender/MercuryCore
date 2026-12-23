BEGIN TRANSACTION;
# A review page loaded before the files were replaced can hold the token from when the reupload started
UPDATE $asset SET reviewToken = rand::id();
UPDATE $asset<-imageAsset<-asset SET reviewToken = rand::id();
COMMIT TRANSACTION;
