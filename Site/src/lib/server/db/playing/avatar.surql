SELECT VALUE record::id(id) FROM $account WHERE fn::userVisible(id, false);
