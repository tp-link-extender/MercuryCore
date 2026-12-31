package main

import (
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/synctest"
	"time"

	pkgplanner "Economy/internal/planner"
	"Economy/ledger"
)

type testLedger struct {
	l *ledger.Ledger
	seq int
}

func TestCleanupSQLSkipsMissingTables(t *testing.T) {
	sql := cleanupSQL(map[string]bool{"asset": true, "comment": true})
	if strings.Contains(sql, "DELETE packageItem") {
		t.Fatalf("cleanup should not touch a missing packageItem table")
	}

	if !strings.Contains(sql, "DELETE asset WHERE record::id(id) IN $removedIds;") {
		t.Fatalf("cleanup should delete removed assets")
	}

	if !strings.Contains(sql, "COMMIT TRANSACTION;") {
		t.Fatalf("cleanup should commit")
	}
}

func TestDeleteFiles(t *testing.T) {
	dir := t.TempDir()
	assets := filepath.Join(dir, "assets")
	thumbs := filepath.Join(dir, "thumbnails")

	if err := os.MkdirAll(assets, 0o755); err != nil {
		t.Fatal(err)
	}

	if err := os.MkdirAll(thumbs, 0o755); err != nil {
		t.Fatal(err)
	}

	for _, path := range []string{filepath.Join(assets, "1"), filepath.Join(thumbs, "1"), filepath.Join(assets, "2")} {
		if err := os.WriteFile(path, []byte("x"), 0o600); err != nil {
			t.Fatal(err)
		}
	}

	report := deleteFiles({1, 2, 3}, assets, thumbs, false)
	if len(report.Deleted) != 3 {
		t.Fatalf("expected 3 deleted files, got %v", report.Deleted)
	}

	if len(report.Missing) != 3 {
		t.Fatalf("expected 3 missing files, got %v", report.Missing)
	}

	if len(report.Errors) != 0 {
		t.Fatalf("unexpected errors: %v", report.Errors)
	}
}

// The Site stores the thumbnails of versioned uploads as <id>-<version>. Other assets' and places' thumbnails must be left alone.
func TestDeleteFilesRemovesVersionedThumbnails(t *testing.T) {
	dir := t.TempDir()

	for _, name := range []string{"1-aaa", "1-bbb", "12-aaa", "place-1-aaa"} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte("x"), 0o600); err != nil {
			t.Fatal(err)
		}
	}

	if report := deleteFiles({1}, filepath.Join(dir, "assets"), dir, false); len(report.Deleted) != 2 || len(report.Errors) != 0 {
		t.Fatalf("expected 2 deleted files and no errors, got %+v", report)
	}

	for _, name := range []string{"12-aaa", "place-1-aaa"} {
		if _, err := os.Stat(filepath.Join(dir, name)); err != nil {
			t.Errorf("%s should be kept: %v", name, err)
		}
	}
}

func newTestLedger(t *testing.T) *testLedger {
	t.Helper()

	l, err := ledger.NewLedger(filepath.Join(t.TempDir(), "ledger.db"))
	if err != nil {
		t.Fatalf("NewLedger: %v", err)
	}

	t.Cleanup(func() {
		l.Close()
	})

	return {
		l: l,
	}
}

func TestPruneInputKeepsLegacyLedgerUnchanged(t *testing.T) {
	path := filepath.Join(t.TempDir(), "legacy.db")
	original, err := ledger.NewLedger(path)
	if err != nil {
		t.Fatal(err)
	}
	user := ledger.User{Id: "author"}
	src := ledger.UnlimitedSource{Id: 123456789}
	if err := original.Transfer(ledger.MakeTransferID(), {{Owner: user}, {Items: {One: {src: {}}}}}); err != nil {
		original.Close()
		t.Fatal(err)
	}
	if err := original.Close(); err != nil {
		t.Fatal(err)
	}
	before, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}

	input, closeInput, err := openPruneInput(path)
	if err != nil {
		t.Fatal(err)
	}
	upgraded := input.OwnsOne(user, src.Create())
	snapshot := input.Inventory(user)
	closeInput()
	if !upgraded || !snapshot.One.Has(src) {
		t.Fatal("expected a source and its creator copy in the working ledger")
	}
	after, err := os.ReadFile(path)
	if err != nil || !bytes.Equal(before, after) {
		t.Fatalf("opening the prune input changed the original ledger: %v", err)
	}
}

func TestPrunePreservesLimitedMarket(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		check := func(err error) {
			t.Helper()

			if err != nil {
				t.Fatal(err)
			}
		}
		old := newTestLedger(t).l
		e := ledger.NewEconomy(old, 0, 0, 0, 0, 0, 0, time.Hour)
		a, b, c := ledger.User{
			Id: "anna",
		}, ledger.User{
			Id: "bob",
		}, ledger.User{
			Id: "cara",
		}
		deadline := time.Now().Add(time.Hour).UnixMilli()
		src, err := e.CreateStaffLimited(a, 3, {
			Enabled: true,
			Deadline: deadline,
		})

		check(err)

		for _, buyer := range []ledger.User{b, a} {
			_, _, err := e.BuyLimitedAsset(buyer, src, 0, 1)

			check(err)
		}

		soldOut, err := e.CreateStaffLimited(a, 1, {
			Enabled: true,
		})

		check(err)

		_, _, err = e.BuyLimitedAsset(b, soldOut, 0, 1)

		check(err)

		closed, err := e.Resellers(soldOut, b)

		check(err)
		time.Sleep(25 * time.Hour)

		_, err = e.MintCurrency(c, 40)

		check(err)
		check(e.ListCopy(src, b, 1, 40))

		page, err := e.Resellers(src, c)

		check(err)
		check(e.BuyResale(src, c, 1, 40, page.Offers[0].ID))
		check(e.ListCopy(src, c, 1, 0))
		check(e.ChangeTrade(a, {
			Action: "offer",
			Other: b.Id,
			Give: {
				Copies: {
					{
						Asset: src.Id,
						Serial: 2,
					},
				},
			},
			Receive: {
				Copies: {
					{
						Asset: soldOut.Id,
						Serial: 1,
					},
				},
			},
		}))

		trades, err := e.Trades(b)

		check(err)

		before, err := e.Resellers(src, c)

		check(err)

		assets := []dbAsset{
			{
				ID: src.Id,
				Type: 2,
			},
			{
				ID: soldOut.Id,
				Type: 2,
			},
		}
		plan, err := buildPlan(old, assets, nil, nil, false, nil)

		check(err)

		out := filepath.Join(t.TempDir(), "pruned.db")
		next, err := ledger.NewLedger(out)

		check(err)
		check(applyPlan(pkgplanner.New(next, 2, "prune"), plan))
		check(next.Close())

		if problems := verifyPlan(out, plan); len(problems) > 0 {
			t.Fatal(problems)
		}

		next, err = ledger.NewLedger(out)

		check(err)

		defer next.Close()

		e = ledger.NewEconomy(next, 0, 0, 0, 0, 0, 0, time.Hour)
		after, err := e.Resellers(src, c)

		check(err)

		values, err := e.TradeValues({
			{
				ID: src.Id,
			},
		})

		check(err)

		if len(values) != 1 || values[0].RTV != 10 {
			t.Fatalf("prune changed resale history: %+v", values)
		}

		if after.Sale.Available || after.Sale.Deadline != deadline || after.OpensAt != before.OpensAt || len(after.Copies) != 1 || after.Copies[0].First != 1 || len(after.Offers) != 1 || after.Offers[0] != before.Offers[0] {
			t.Fatalf("prune changed limited market: before %+v, after %+v", before, after)
		}

		check(e.BuyResale(src, b, 1, 0, before.Offers[0].ID))

		reopened, err := e.Resellers(soldOut, b)

		check(err)

		if !reopened.CanSell || reopened.OpensAt != closed.OpensAt {
			t.Fatalf("prune restarted the sell-out wait: %+v", reopened)
		}

		if len(reopened.Reserved) != 1 || reopened.Reserved[0] != 1 {
			t.Fatal("prune lost a pending trade reservation")
		}

		check(e.ChangeTrade(b, {
			Action: "accept",
			ID: trades[0].ID,
		}))
		check(e.ListCopy(soldOut, a, 1, 1))
	})
}

func (tl *testLedger) apply(t *testing.T, tfs ...ledger.Transfer) {
	t.Helper()

	ids := make([]ledger.TransferID, len(tfs))

	for i := range tfs {
		tl.seq++
		ids[i] = ledger.NewTransferID(uint64(tl.seq), "test")
	}

	if err := tl.l.Import(ids, tfs); err != nil {
		t.Fatalf("Import: %v", err)
	}
}

func mintCurrency(t *testing.T, tl *testLedger, user string, qty ledger.Quantity) {
	t.Helper()
	tl.apply(t, {
		{
			Items: {
				Many: {
					ledger.Currency{
						Id: 0,
					}: qty,
				},
			},
		},
		{
			Owner: ledger.User{
				Id: user,
			},
		},
	})
}

func mintOne(t *testing.T, tl *testLedger, user string, items ...ledger.CanOwnOne) {
	t.Helper()

	one := make(ledger.ItemsOne, len(items))

	for _, item := range items {
		one[item] = {}
	}

	tl.apply(t, {
		{
			Owner: ledger.User{
				Id: user,
			},
		},
		{
			Items: {
				One: one,
			},
		},
	})
}

func TestPruneDropsLedgerOrphans(t *testing.T) {
	tl := newTestLedger(t)

	mintCurrency(t, tl, "userA", 10)
	mintOne(t, tl, "userA", ledger.UnlimitedSource{
		Id: 99,
	})

	assets := []dbAsset{
		{
			ID: 1,
			Type: 11,
			Name: "Known",
		},
	}
	removeTypes := map[int]struct{}{32: {}}

	if _, err := buildPlan(tl.l, assets, nil, removeTypes, false, nil); err == nil {
		t.Fatalf("expected an orphan error")
	}

	plan, err := buildPlan(tl.l, assets, nil, removeTypes, true, nil)
	if err != nil {
		t.Fatalf("buildPlan with drop-orphans: %v", err)
	}

	if _, ok := plan.removed[99]; !ok {
		t.Fatalf("expected orphan 99 to be removed")
	}
}

func moveMany(t *testing.T, tl *testLedger, from, to ledger.Owner, item ledger.CanOwnMany, qty ledger.Quantity) {
	t.Helper()
	tl.apply(t, {
		{
			Owner: from,
			Items: {
				Many: {
					item: qty,
				},
			},
		},
		{
			Owner: to,
		},
	})
}

func moveOne(t *testing.T, tl *testLedger, from, to ledger.Owner, item ledger.CanOwnOne) {
	t.Helper()
	tl.apply(t, {
		{
			Owner: from,
			Items: {
				One: {
					item: {},
				},
			},
		},
		{
			Owner: to,
		},
	})
}

func TestResolveUserOwnerFollowsSources(t *testing.T) {
	tl := newTestLedger(t)
	src := ledger.UnlimitedSource{
		Id: 1,
	}

	mintOne(t, tl, "userA", src)

	owner, ok := resolveUserOwner(tl.l, src)
	if !ok || owner.Id != "userA" {
		t.Fatalf("expected the user owner, got %v (%v)", owner, ok)
	}

	// A source owned by another source resolves through to the user at the end of the chain
	inner := ledger.UnlimitedSource{
		Id: 2,
	}

	mintOne(t, tl, "userA", inner)
	moveOne(t, tl, ledger.User{
		Id: "userA",
	}, src, inner)

	owner, ok = resolveUserOwner(tl.l, inner)

	if !ok || owner.Id != "userA" {
		t.Fatalf("expected the chained user owner, got %v (%v)", owner, ok)
	}
}

func TestResolveUserOwnerRejectsCycles(t *testing.T) {
	tl := newTestLedger(t)
	a := ledger.UnlimitedSource{
		Id: 1,
	}
	b := ledger.UnlimitedSource{
		Id: 2,
	}

	mintOne(t, tl, "userA", a, b)
	moveOne(t, tl, ledger.User{
		Id: "userA",
	}, a, b)
	moveOne(t, tl, ledger.User{
		Id: "userA",
	}, b, a)

	if owner, ok := resolveUserOwner(tl.l, a); ok {
		t.Fatalf("expected a cycle to be rejected, got %v", owner)
	}
}

func fixturePlan(t *testing.T) (*testLedger, []dbAsset, *prunePlan) {
	t.Helper()

	const (
		userA = "userA"
		userB = "userB"
		retained uint32 = 1_000
		packageChild uint32 = 1_001
		retainedTwo uint32 = 1_002
		hat uint32 = 2_000
		packageHat uint32 = 2_001
		pkg uint32 = 3_000
		imageAsset uint32 = 4_000
		limited uint32 = 5_000
	)

	tl := newTestLedger(t)

	mintCurrency(t, tl, userA, 100)
	mintCurrency(t, tl, userB, 50)
	mintOne(t, tl, userA, ledger.NewPlace(10))
	mintOne(t, tl, userB, ledger.NewGroup("group1"))
	mintOne(t, tl, userA, ledger.UnlimitedSource{
		Id: retained,
	}, ledger.UnlimitedSource{
		Id: packageChild,
	}, ledger.UnlimitedSource{
		Id: retainedTwo,
	}, ledger.UnlimitedSource{
		Id: hat,
	}, ledger.UnlimitedSource{
		Id: packageHat,
	}, ledger.UnlimitedSource{
		Id: imageAsset,
	}, ledger.LimitedSource{
		Id: limited,
	}, ledger.PackageSource{
		Id: pkg,
	})
	moveOne(t, tl, ledger.UnlimitedSource{
		Id: retained,
	}, ledger.User{
		Id: userB,
	}, ledger.UnlimitedAsset{
		Id: retained,
	})
	moveOne(t, tl, ledger.UnlimitedSource{
		Id: retainedTwo,
	}, ledger.User{
		Id: userB,
	}, ledger.UnlimitedAsset{
		Id: retainedTwo,
	})
	moveOne(t, tl, ledger.UnlimitedSource{
		Id: hat,
	}, ledger.User{
		Id: userB,
	}, ledger.UnlimitedAsset{
		Id: hat,
	})
	moveOne(t, tl, ledger.UnlimitedSource{
		Id: imageAsset,
	}, ledger.User{
		Id: userB,
	}, ledger.UnlimitedAsset{
		Id: imageAsset,
	})
	// Package contents are sources held by the package source.
	tl.apply(t, {
		{
			Owner: ledger.User{
				Id: userA,
			},
			Items: {
				One: {
					ledger.UnlimitedSource{
						Id: packageChild,
					}: {},
					ledger.UnlimitedSource{
						Id: packageHat,
					}: {},
				},
			},
		},
		{
			Owner: ledger.PackageSource{
				Id: pkg,
			},
		},
	})
	// The package itself and a child are sold to userB.
	moveOne(t, tl, ledger.PackageSource{
		Id: pkg,
	}, ledger.User{
		Id: userB,
	}, ledger.Package{
		Id: pkg,
	})
	moveOne(t, tl, ledger.PackageSource{
		Id: pkg,
	}, ledger.User{
		Id: userB,
	}, ledger.UnlimitedAsset{
		Id: packageChild,
	})
	// Currency held directly by the package source is burned with it.
	tl.apply(t, {
		{
			Items: {
				Many: {
					ledger.Currency{
						Id: 0,
					}: 5,
				},
			},
		},
		{
			Owner: ledger.PackageSource{
				Id: pkg,
			},
		},
	})
	// Limited stock: two left, one sold.
	tl.apply(t, {
		{
			Items: {
				Many: {
					ledger.LimitedAsset{
						Id: limited,
					}: 3,
				},
			},
		},
		{
			Owner: ledger.LimitedSource{
				Id: limited,
			},
		},
	})
	moveMany(t, tl, ledger.LimitedSource{
		Id: limited,
	}, ledger.User{
		Id: userB,
	}, ledger.LimitedAsset{
		Id: limited,
	}, 1)

	assets := []dbAsset{
		{
			ID: retained,
			Type: 11,
			Name: "Retained shirt",
		},
		{
			ID: packageChild,
			Type: 11,
			Name: "Package shirt",
		},
		{
			ID: retainedTwo,
			Type: 11,
			Name: "Retained shirt two",
		},
		{
			ID: hat,
			Type: 8,
			Name: "Hat",
		},
		{
			ID: packageHat,
			Type: 8,
			Name: "Package hat",
		},
		{
			ID: pkg,
			Type: 32,
			Name: "Package",
		},
		{
			ID: imageAsset,
			Type: 1,
			Name: "Image",
		},
		{
			ID: limited,
			Type: 11,
			Name: "Limited shirt",
		},
	}
	removeTypes := map[int]struct{}{8: {}, 18: {}, 19: {}, 32: {}}

	plan, err := buildPlan(tl.l, assets, nil, removeTypes, false, func([]uint32) ([]uint32, error) {
		return {imageAsset}, nil
	})
	if err != nil {
		t.Fatalf("buildPlan: %v", err)
	}

	return tl, assets, plan
}

func TestPruneBuildsVerifiedLedger(t *testing.T) {
	_, _, plan := fixturePlan(t)
	out := filepath.Join(t.TempDir(), "pruned.db")

	l, err := ledger.NewLedger(out)
	if err != nil {
		t.Fatalf("NewLedger: %v", err)
	}

	p := pkgplanner.New(l, 2, "prune")

	if err := applyPlan(p, plan); err != nil {
		t.Fatalf("plan: %v", err)
	}

	if err := l.Close(); err != nil {
		t.Fatalf("close: %v", err)
	}

	if problems := verifyPlan(out, plan); len(problems) > 0 {
		t.Fatalf("verification failed: %v", problems)
	}

	check, err := ledger.NewLedger(out)
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}

	defer check.Close()

	if !check.OwnsOne(ledger.User{
		Id: "userB",
	}, ledger.UnlimitedAsset{
		Id: 1_000,
	}) {
		t.Fatalf("retained asset 1000 missing")
	}

	if check.OwnsOne(ledger.User{
		Id: "userB",
	}, ledger.UnlimitedAsset{
		Id: 1_001,
	}) {
		t.Fatalf("package child asset 1001 should be gone")
	}

	if len(check.PackageItems()) != 0 {
		t.Fatalf("package items should be empty")
	}

	if got := check.OwnsMany(ledger.User{
		Id: "userB",
	}, ledger.LimitedAsset{
		Id: 5_000,
	}); got != 1 {
		t.Fatalf("expected 1 limited asset, got %d", got)
	}

	if got := check.Inventory(ledger.LimitedSource{
		Id: 5_000,
	}).Many[ledger.LimitedAsset{
		Id: 5_000,
	}]; got != 2 {
		t.Fatalf("expected 2 limited stock, got %d", got)
	}
}

func TestPrunePlanRemovesPackagesAndChildren(t *testing.T) {
	_, _, plan := fixturePlan(t)

	for _, id := range []uint32{1_001, 2_000, 2_001, 3_000, 4_000} {
		if _, ok := plan.removed[id]; !ok {
			t.Fatalf("expected asset %d to be removed", id)
		}
	}

	for _, id := range []uint32{1_000, 1_002, 5_000} {
		if _, ok := plan.removed[id]; ok {
			t.Fatalf("expected asset %d to be retained", id)
		}
	}

	if _, ok := plan.sources[1_001]; ok {
		t.Fatalf("package child source should not be retained")
	}

	if _, ok := plan.sources[1_000]; !ok {
		t.Fatalf("retained source 1000 missing")
	}

	if plan.packageChildren != 2 {
		t.Fatalf("expected 2 package children, got %d", plan.packageChildren)
	}

	if plan.totalBalances() != 150 {
		t.Fatalf("expected 150 retained currency, got %d", plan.totalBalances())
	}

	if plan.totalPackageBurned() != 5 {
		t.Fatalf("expected 5 package currency burned, got %d", plan.totalPackageBurned())
	}
}

func TestPruneRemovesDatabasePackageChildren(t *testing.T) {
	tl, assets, _ := fixturePlan(t)
	removeTypes := map[int]struct{}{8: {}, 18: {}, 19: {}, 32: {}}

	plan, err := buildPlan(tl.l, assets, {
		{
			PackageID: 3_000,
			ChildID: 1_002,
		},
	}, removeTypes, false, nil)
	if err != nil {
		t.Fatalf("buildPlan: %v", err)
	}

	if _, ok := plan.removed[1_002]; !ok {
		t.Fatalf("expected database package child 1002 to be removed")
	}
}
