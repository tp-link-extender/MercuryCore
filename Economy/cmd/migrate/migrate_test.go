package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	pkgplanner "Economy/internal/planner"
	"Economy/ledger"
)

func TestParseOldLedger(t *testing.T) {
	const content string = `Mint {"To":"userA","Amount":10000000,"Note":"Stipend","Time":1,"Id":"a"}
Burn {"From":"userA","Amount":2500000,"Note":"Created asset","Link":"/catalog/1/x","Returns":{},"Time":2,"Id":"b"}
Transaction {"From":"userA","To":"userB","Amount":5000000,"Note":"Purchase","Link":"/catalog/1/x","Returns":{},"Time":3,"Id":"c"}
`

	path := filepath.Join(t.TempDir(), "legacy-ledger")

	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}

	s := &legacySnapshot{
		BalancesMicro: make(map[string]uint64),
		DustMicro: make(map[string]uint64),
		LastStipends: make(map[string]uint64),
	}

	if err := parseOldLedger(path, s); err != nil {
		t.Fatalf("parseOldLedger: %v", err)
	}

	if got := s.BalancesMicro["userA"]; got != 2_500_000 {
		t.Fatalf("expected userA balance 2500000 micro, got %d", got)
	}

	if got := s.BalancesMicro["userB"]; got != 5_000_000 {
		t.Fatalf("expected userB balance 5000000 micro, got %d", got)
	}

	if got := s.DustMicro["userA"]; got != 500_000 {
		t.Fatalf("expected userA dust 500000, got %d", got)
	}

	if got := s.LastStipends["userA"]; got != 1 {
		t.Fatalf("expected last stipend 1, got %d", got)
	}
}

func TestParseOldLedgerRejectsReturns(t *testing.T) {
	const content string = `Transaction {"From":"userA","To":"userB","Amount":1000000,"Note":"swap","Link":"/","Returns":{"asset-1":1},"Time":1,"Id":"a"}
`

	path := filepath.Join(t.TempDir(), "legacy-ledger")

	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}

	s := &legacySnapshot{
		BalancesMicro: make(map[string]uint64),
		DustMicro: make(map[string]uint64),
		LastStipends: make(map[string]uint64),
	}
	err := parseOldLedger(path, s)

	if err == nil || !strings.Contains(err.Error(), "returns") {
		t.Fatalf("expected unsupported returns error, got %v", err)
	}
}

func TestReadSnapshotRejectsOldVersion(t *testing.T) {
	path := filepath.Join(t.TempDir(), "snapshot.json")

	if err := os.WriteFile(path, []byte(`{"version":1}`), 0o600); err != nil {
		t.Fatal(err)
	}

	if _, err := readSnapshot(path); err == nil {
		t.Fatalf("expected an old snapshot version to be rejected")
	}
}

func containsError(errors []string, want string) bool {
	for _, err := range errors {
		if strings.Contains(err, want) {
			return true
		}
	}

	return false
}

func fixtureSnapshot() *legacySnapshot {
	return {
		Version: 2,
		OldLedger: "testdata/old-ledger",
		Users: {"userA", "userB"},
		Assets: {
			{
				ID: 1,
				Type: 8,
				Name: "Standalone",
			},
			{
				ID: 2,
				Type: 32,
				Name: "Package",
			},
			{
				ID: 3,
				Type: 8,
				Name: "Child",
			},
			{
				ID: 4,
				Type: 32,
				Name: "Nested Package",
			},
			{
				ID: 5,
				Type: 11,
				Name: "Nested Child",
			},
		},
		Creators: {
			{
				AssetID: 1,
				UserID: "userA",
			},
			{
				AssetID: 2,
				UserID: "userA",
			},
			{
				AssetID: 3,
				UserID: "userA",
			},
			{
				AssetID: 4,
				UserID: "userA",
			},
			{
				AssetID: 5,
				UserID: "userA",
			},
		},
		AssetOwners: {
			{
				AssetID: 1,
				UserID: "userB",
			},
			{
				AssetID: 2,
				UserID: "userB",
			},
			{
				AssetID: 3,
				UserID: "userB",
			},
			{
				AssetID: 4,
				UserID: "userB",
			},
			{
				AssetID: 5,
				UserID: "userB",
			},
		},
		PackageChildren: {
			{
				PackageID: 2,
				ChildID: 3,
			},
			{
				PackageID: 2,
				ChildID: 4,
			},
			{
				PackageID: 4,
				ChildID: 5,
			},
		},
		Places: {
			{
				ID: 10,
				Name: "Place",
			},
		},
		PlaceOwners: {
			{
				PlaceID: 10,
				UserID: "userA",
			},
		},
		Groups: {
			{
				ID: "group1",
				Name: "Group",
			},
		},
		GroupOwners: {
			{
				GroupID: "group1",
				UserID: "userA",
			},
		},
		BalancesMicro: map[string]uint64{"userA": 50_000_000, "userB": 2_500_000},
		DustMicro: map[string]uint64{"userB": 500_000},
		LastStipends: {},
	}
}

// The old ledger is the only archive of its history, so --force must not replace it, whichever path it is given by.
func TestForceKeepsInputs(t *testing.T) {
	dir := t.TempDir()
	oldLedger := filepath.Join(dir, "ledger")
	input := filepath.Join(dir, "snapshot.json")
	link := filepath.Join(dir, "link")

	if err := os.WriteFile(oldLedger, []byte("history"), 0o600); err != nil {
		t.Fatalf("write old ledger: %v", err)
	}

	if err := os.Link(oldLedger, link); err != nil {
		t.Fatalf("link: %v", err)
	}

	s := fixtureSnapshot()
	s.OldLedger = oldLedger

	if err := pkgplanner.WriteJSON(input, s); err != nil {
		t.Fatalf("write snapshot: %v", err)
	}

	for _, out := range []string{oldLedger, link, input} {
		before, err := os.ReadFile(out)
		if err != nil {
			t.Fatalf("read %s: %v", out, err)
		}

		rep := &report{
			Counts: make(map[string]int),
		}

		if err := runMigrate({
			input: input,
			out: out,
			force: true,
			batchSize: 10,
		}, rep); err == nil {
			t.Errorf("expected --out %s to be refused", out)
		}

		after, err := os.ReadFile(out)
		if err != nil {
			t.Fatalf("%s is gone: %v", out, err)
		}

		if string(after) != string(before) {
			t.Fatalf("%s was replaced", out)
		}
	}
}

func TestMigrationFixture(t *testing.T) {
	s := fixtureSnapshot()
	data := buildMigrationData(s, "", false)

	if len(data.errors) > 0 {
		t.Fatalf("unexpected validation errors: %v", data.errors)
	}

	path := filepath.Join(t.TempDir(), "migrated.db")

	l, err := ledger.NewLedger(path)
	if err != nil {
		t.Fatalf("NewLedger: %v", err)
	}

	p := pkgplanner.New(l, 3, "migrate")

	if err := plan(p, data); err != nil {
		t.Fatalf("plan: %v", err)
	}

	if err := l.Close(); err != nil {
		t.Fatalf("close: %v", err)
	}

	if problems := verifyLedger(path, data); len(problems) > 0 {
		t.Fatalf("verification failed: %v", problems)
	}
}

func TestMigrationCountsCreatorCopies(t *testing.T) {
	dir := t.TempDir()
	input := filepath.Join(dir, "snapshot.json")
	out := filepath.Join(dir, "ledger.db")
	s := fixtureSnapshot()
	// A previous purchase must not result in a second grant. The nested child belongs to the outer package creator.
	s.AssetOwners = append(s.AssetOwners, legacyAssetOwner{AssetID: 1, UserID: "userA"})
	s.Creators[4].UserID = "userB"
	if err := pkgplanner.WriteJSON(input, s); err != nil {
		t.Fatal(err)
	}
	rep := &report{Counts: make(map[string]int)}
	if err := runMigrate({input: input, out: out, batchSize: 2}, rep); err != nil {
		t.Fatal(err)
	}
	if rep.Counts["assetOwnerships"] != 10 {
		t.Fatalf("expected 5 assets for each of 2 users, got %v", rep.Counts)
	}
	for range 2 {
		l, err := ledger.NewLedger(out)
		if err != nil {
			t.Fatal(err)
		}
		history, err := l.TransferHistory(rep.Counts["transfers"] + 1)
		owns := l.OwnsOne(ledger.User{Id: "userA"}, ledger.UnlimitedAsset{Id: 5})
		if closeErr := l.Close(); closeErr != nil {
			t.Fatal(closeErr)
		}
		if err != nil || !owns || len(history) != rep.Counts["transfers"] {
			t.Fatalf("nested creator copy=%t, transfers=%d, report=%v, error=%v", owns, len(history), rep.Counts, err)
		}
	}
}

func TestMigrationRejectsMissingUser(t *testing.T) {
	s := fixtureSnapshot()
	s.Users = {"userA"}
	data := buildMigrationData(s, "", false)

	if len(data.errors) == 0 {
		t.Fatalf("expected missing-user errors")
	}

	var found bool

	for _, err := range data.errors {
		if strings.Contains(err, "missing user userB") {
			found = true
		}
	}

	if !found {
		t.Fatalf("expected missing user error, got %v", data.errors)
	}
}

func TestMigrationRejectsMultiplePackageParents(t *testing.T) {
	s := fixtureSnapshot()
	s.PackageChildren = append(s.PackageChildren, {
		PackageID: 4,
		ChildID: 3,
	})
	data := buildMigrationData(s, "", false)

	if len(data.errors) == 0 {
		t.Fatalf("expected a multiple-package-parent error")
	}

	var found bool

	for _, err := range data.errors {
		if strings.Contains(err, "multiple packages") {
			found = true
		}
	}

	if !found {
		t.Fatalf("expected multiple-package-parent error, got %v", data.errors)
	}
}

func TestMigrationRejectsMultipleSourceOwners(t *testing.T) {
	t.Run("creator", func(t *testing.T) {
		s := fixtureSnapshot()
		s.Creators = append(s.Creators, {
			AssetID: 1,
			UserID: "userB",
		})

		if data := buildMigrationData(s, "", false); !containsError(data.errors, "multiple creators") {
			t.Fatalf("expected a multiple-creators error, got %v", data.errors)
		}
	})
	t.Run("place", func(t *testing.T) {
		s := fixtureSnapshot()
		s.PlaceOwners = append(s.PlaceOwners, {
			PlaceID: 10,
			UserID: "userB",
		})

		if data := buildMigrationData(s, "", false); !containsError(data.errors, "place 10 has multiple owners") {
			t.Fatalf("expected a multiple-place-owners error, got %v", data.errors)
		}
	})
	t.Run("group", func(t *testing.T) {
		s := fixtureSnapshot()
		s.GroupOwners = append(s.GroupOwners, {
			GroupID: "group1",
			UserID: "userB",
		})

		if data := buildMigrationData(s, "", false); !containsError(data.errors, `group "group1" has multiple owners`) {
			t.Fatalf("expected a multiple-group-owners error, got %v", data.errors)
		}
	})
}

func TestMigrationRejectsUnknownFallbackUser(t *testing.T) {
	s := fixtureSnapshot()

	if data := buildMigrationData(s, "missing", true); len(data.errors) == 0 {
		t.Fatalf("expected an unknown fallback user error")
	}
}

func TestMigrationSkipsMissingUser(t *testing.T) {
	s := fixtureSnapshot()
	s.Users = {"userA"}
	data := buildMigrationData(s, "", true)

	if len(data.errors) > 0 {
		t.Fatalf("unexpected validation errors: %v", data.errors)
	}

	if _, ok := data.balancesMicro["userB"]; ok {
		t.Fatalf("expected the missing user's balance to be skipped")
	}

	if len(data.owners) != 0 {
		t.Fatalf("expected the missing user's asset ownership to be skipped")
	}
}

func TestMigrationSkipsPackageOrphans(t *testing.T) {
	s := fixtureSnapshot()
	s.PackageChildren = append(s.PackageChildren, {
		PackageID: 999,
		ChildID: 3,
	}, {
		PackageID: 2,
		ChildID: 999,
	})
	data := buildMigrationData(s, "", true)

	if len(data.errors) > 0 {
		t.Fatalf("unexpected validation errors: %v", data.errors)
	}

	var found int

	for _, warning := range data.warnings {
		if strings.Contains(warning, "missing") {
			found++
		}
	}

	if found < 2 {
		t.Fatalf("expected missing package and asset warnings, got %v", data.warnings)
	}
}
