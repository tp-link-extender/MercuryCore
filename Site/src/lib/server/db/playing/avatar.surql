SELECT record::id(id) AS account, avatarRender AS version FROM $account WHERE fn::userVisible(id, false);
