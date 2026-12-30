BEGIN TRANSACTION;
LET $assetId = record::id($asset);
LET $commentIds = (SELECT VALUE record::id(id) FROM comment WHERE type[0] = "asset" AND type[1] = $assetId);

# Remove everything that points at the asset or its comments, so none of it stays reachable after the asset is gone
DELETE createdComment WHERE record::id(out) IN $commentIds;
DELETE commentLink WHERE record::id(in) IN $commentIds OR record::id(out) IN $commentIds;
DELETE likes WHERE record::id(out) IN $commentIds OR out = $asset;
DELETE dislikes WHERE record::id(out) IN $commentIds OR out = $asset;
DELETE comment WHERE record::id(id) IN $commentIds;
# Invalidate both published and in-flight previews before removing the equipped item.
LET $wearers = array::distinct(SELECT VALUE in FROM wearing WHERE out = $asset);
LET $refresh = SELECT record::id(id) AS account, username, avatarRender AS version FROM $wearers;
UPDATE $wearers SET avatarTask = NONE, avatarRender = NONE, avatarModel = NONE, appearanceChanged = time::now() RETURN NONE;
DELETE wearing WHERE out = $asset;
DELETE recentlyWorn WHERE out = $asset;
DELETE imageAsset WHERE in = $asset OR out = $imageAsset;
DELETE notification WHERE (type = "ItemPurchase" AND relativeId = <string> $assetId) OR relativeId IN $commentIds;
DELETE render WHERE relativeId = $assetId AND type != "Avatar";
DELETE $asset;
DELETE $imageAsset;
fn::auditLog("Moderation", $note, $user);
RETURN $refresh;
COMMIT TRANSACTION;
