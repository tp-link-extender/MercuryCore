package main

import (
	"Economy/ledger"
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestApplyWipe(t *testing.T) {
	for _, rollback := range []bool{false, true} {
		dir := t.TempDir()
		input := filepath.Join(dir, "mydb.db")
		l, err := ledger.NewLedger(input)
		if err != nil {
			t.Fatal(err)
		}
		e := ledger.NewEconomy(l, 10, 5, 1, 1, 1, 100, time.Hour)
		user := ledger.User{Id: "test"}
		if _, err := e.MintCurrency(user, 100); err != nil {
			t.Fatal(err)
		}
		place, _, err := e.CreatePlace(user)
		if err != nil {
			t.Fatal(err)
		}
		if err := l.Close(); err != nil {
			t.Fatal(err)
		}
		for _, name := range []string{"places", "icons", "thumbnails"} {
			if err := os.Mkdir(filepath.Join(dir, name), 0o700); err != nil {
				t.Fatal(err)
			}
		}
		failed := errors.New("transaction failed")
		err = applyWipe(input, dir, func() error {
			if rollback {
				return failed
			}
			return nil
		})
		if rollback && !errors.Is(err, failed) || !rollback && err != nil {
			t.Fatalf("rollback=%v: %v", rollback, err)
		}
		for _, name := range []string{"places", "icons", "thumbnails"} {
			path := filepath.Join(dir, name)
			if !rollback && name != "thumbnails" {
				if _, err := os.Stat(path); !errors.Is(err, os.ErrNotExist) {
					t.Fatalf("expected %s to be archived", path)
				}
				path += backupSuffix
			}
			if _, err := os.Stat(path); err != nil {
				t.Fatal(err)
			}
		}
		check, err := ledger.NewLedger(input)
		if err != nil {
			t.Fatal(err)
		}
		if check.OwnsOne(user, place) != rollback {
			t.Fatal("unexpected active ledger")
		}
		if err := check.Close(); err != nil {
			t.Fatal(err)
		}
	}
}

func TestWipePlaces(t *testing.T) {
	dir := t.TempDir()
	input := filepath.Join(dir, "original.db")
	output := filepath.Join(dir, "new.db")
	l, err := ledger.NewLedger(input)
	if err != nil {
		t.Fatal(err)
	}
	e := ledger.NewEconomy(l, 10, 5, 1, 1, 1, 100, time.Hour)
	user := ledger.User{Id: "test"}
	stipend, err := e.MintCurrency(user, 100)
	if err != nil {
		t.Fatal(err)
	}
	group, _, err := e.CreateGroup(user)
	if err != nil {
		t.Fatal(err)
	}
	place, purchase, err := e.CreatePlace(user)
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := e.CreatePlace(user); err != nil {
		t.Fatal(err)
	}
	if err := l.Close(); err != nil {
		t.Fatal(err)
	}
	before, err := os.ReadFile(input)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := wipePlaces(input, input); err == nil {
		t.Fatal("accepted in-place overwrite")
	}
	if n, err := wipePlaces(input, output); err != nil || n != 2 {
		t.Fatalf("removed %d ownerships: %v", n, err)
	}
	after, err := os.ReadFile(input)
	if err != nil || !bytes.Equal(before, after) {
		t.Fatal("source changed")
	}
	if n, err := wipePlaces(output, filepath.Join(dir, "again.db")); err != nil || n != 0 {
		t.Fatalf("repeat removed %d ownerships: %v", n, err)
	}
	check, err := ledger.NewLedger(output)
	if err != nil {
		t.Fatal(err)
	}
	defer check.Close()
	if check.OwnsOne(user, place) || !check.OwnsOne(user, group) {
		t.Fatal("incorrect inventory")
	}
	if balance := ledger.NewEconomy(check, 10, 5, 1, 1, 1, 100, time.Hour).Balance(user); balance != 75 {
		t.Fatalf("unexpected balance %d", balance)
	}
	if last, ok := check.GetUserLastStipend(user); !ok || last != stipend {
		t.Fatal("stipend changed")
	}
	if _, err := check.GetTransfer(purchase); err != nil {
		t.Fatalf("missing purchase: %v", err)
	}
}
