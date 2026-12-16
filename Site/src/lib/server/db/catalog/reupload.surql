BEGIN TRANSACTION;
UPDATE $asset SET visibility = $visibility;
UPDATE $asset->imageAsset->asset SET visibility = $visibility;
fn::auditLog("Upload", $note, $user);
COMMIT TRANSACTION;
