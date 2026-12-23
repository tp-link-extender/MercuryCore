BEGIN TRANSACTION;
# The asset may have been moderated or purged while the file was still uploading
LET $matched = UPDATE $asset SET reviewToken = rand::id(), visibility = $visibility
	WHERE visibility != "Moderated" OR $allowModerated
	RETURN BEFORE;
IF array::len($matched) {
	UPDATE $asset->imageAsset->asset SET visibility = $visibility;
	# A texture is reviewed as part of its item
	UPDATE $asset<-imageAsset<-asset SET reviewToken = rand::id();
	fn::auditLog("Upload", $note, $user);
};
RETURN array::len($matched) > 0;
COMMIT TRANSACTION;
