BEGIN TRANSACTION;
INSERT INTO fflag $flags;
CREATE fflagSeed:settings SET seededAt = time::now();
COMMIT TRANSACTION;
