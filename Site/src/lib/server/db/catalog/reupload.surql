BEGIN TRANSACTION;
# The asset may have been moderated or purged while the file was still uploading
LET $matched = UPDATE $asset SET visibility = $visibility
	WHERE visibility != "Moderated" OR $allowModerated
	RETURN BEFORE;
IF array::len($matched) {
	UPDATE $asset->imageAsset->asset SET visibility = $visibility;
	fn::auditLog("Upload", $note, $user);
};
RETURN array::len($matched) > 0;
COMMIT TRANSACTION;
