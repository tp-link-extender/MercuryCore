// Command wipeplaces prepares a ledger copy or applies the one-off removal of existing places.
package main

import (
	sdb "Economy/internal/surreal"
	"Economy/ledger"
	"errors"
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"reflect"
	"time"

	bolt "go.etcd.io/bbolt"
)

func snapshot(src *bolt.DB, dst *os.File) error {
	return src.View(func(tx *bolt.Tx) error {
		if tx.Bucket([]byte("ledger")) == nil {
			return fmt.Errorf("source has no Economy ledger bucket")
		}
		_, err := tx.WriteTo(dst)
		return err
	})
}

func wipePlaces(input, output string) (int, error) {
	src, err := bolt.Open(input, 0o600, &bolt.Options{ReadOnly: true, Timeout: 5 * time.Second})
	if err != nil {
		return 0, fmt.Errorf("open offline ledger: %w", err)
	}
	defer src.Close()

	dst, err := os.OpenFile(output, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o600)
	if err != nil {
		return 0, err
	}
	verified := false
	defer func() {
		if !verified {
			if err := os.Remove(output); err != nil {
				log.Printf("discard unverified output %s: %v", output, err)
			}
		}
	}()
	err = snapshot(src, dst)
	closeErr := dst.Close()
	if err != nil {
		return 0, err
	}
	if closeErr != nil {
		return 0, closeErr
	}

	l, err := ledger.NewLedger(output)
	if err != nil {
		return 0, err
	}
	one, many := l.AllOneItems(), l.AllManyItems()
	var ids []ledger.TransferID
	var burns []ledger.Transfer
	for item, owners := range one {
		if _, ok := item.(ledger.Place); !ok {
			continue
		}
		for owner := range owners {
			// The original purchase includes payment. Burn only the place so the fee and history stay intact.
			ids = append(ids, ledger.MakeTransferID())
			burns = append(burns, ledger.Transfer{
				{Owner: owner, Items: ledger.Items{One: ledger.ItemsOne{item: {}}}},
			})
		}
		clear(owners)
	}
	err = l.Import(ids, burns)
	closeErr = l.Close()
	if err != nil {
		return 0, err
	}
	if closeErr != nil {
		return 0, closeErr
	}

	check, err := ledger.NewLedger(output)
	if err != nil {
		return 0, err
	}
	matches := reflect.DeepEqual(one, check.AllOneItems()) && reflect.DeepEqual(many, check.AllManyItems())
	if err := check.Close(); err != nil {
		return 0, err
	}
	if !matches {
		return 0, fmt.Errorf("replayed balances or ownership differ from the expected state")
	}
	verified = true
	return len(burns), nil
}

const clearPlaces = `
BEGIN TRANSACTION;
DELETE playing;
DELETE likes WHERE record::table(out) = "place";
DELETE dislikes WHERE record::table(out) = "place";
DELETE place;
COMMIT TRANSACTION;`

const backupSuffix = ".before-place-wipe"

// Install the verified copy and archive the old files while all writers are offline.
// If any step fails, put the original files back in reverse order.
func applyWipe(input, data string, clearSite func() error) (err error) {
	if info, err := os.Stat(data); err != nil || !info.IsDir() {
		return fmt.Errorf("expected a Site data directory at %s", data)
	}
	paths := []string{input}
	for _, name := range []string{"places", "icons"} {
		path := filepath.Join(data, name)
		info, err := os.Lstat(path)
		if errors.Is(err, os.ErrNotExist) {
			continue
		}
		if err != nil || !info.IsDir() {
			return fmt.Errorf("expected a directory at %s", path)
		}
		paths = append(paths, path)
	}
	for _, path := range paths {
		if _, err := os.Lstat(path + backupSuffix); !errors.Is(err, os.ErrNotExist) {
			return fmt.Errorf("cannot safely create backup at %s%s", path, backupSuffix)
		}
	}
	info, err := os.Lstat(input)
	if err != nil || !info.Mode().IsRegular() {
		return fmt.Errorf("expected a regular ledger file at %s", input)
	}
	output := input + ".without-places"
	if _, err := wipePlaces(input, output); err != nil {
		return err
	}

	for _, path := range paths {
		backup := path + backupSuffix
		if err := os.Rename(path, backup); err != nil {
			return err
		}
		defer func() {
			if err != nil {
				err = errors.Join(err, os.Rename(backup, path))
			}
		}()
	}
	if err := os.Rename(output, input); err != nil {
		return err
	}
	if err := clearSite(); err != nil {
		return errors.Join(fmt.Errorf("check the Site transaction before restarting: %w", err), os.Rename(input, output))
	}
	return nil
}

func runUpgrade(input, data, endpoint string) error {
	user := sdb.DefaultUser()
	client, err := sdb.NewWithTimeout(endpoint, "main", "main", user, sdb.Password(user, ""), 5*time.Minute)
	if err != nil {
		return err
	}
	defer client.Close()
	if err := sdb.Exec(client, "INFO FOR TABLE place;", nil); err != nil {
		return err
	}
	return applyWipe(input, data, func() error {
		return sdb.Exec(client, clearPlaces, nil)
	})
}

func main() {
	input := flag.String("db", "", "offline Economy ledger to read")
	output := flag.String("out", "", "prepare a ledger copy only, without changing the Site")
	apply := flag.Bool("apply", false, "replace the offline ledger, archive place files and icons, and delete Site places")
	data := flag.String("data", "", "Site data directory (required with -apply)")
	endpoint := flag.String("surreal", "http://localhost:8000", "SurrealDB HTTP endpoint")
	flag.Parse()
	copyOnly := !*apply && *output != "" && *data == ""
	upgrade := *apply && *data != "" && *output == ""
	if *input == "" || flag.NArg() != 0 || !(copyOnly || upgrade) {
		flag.Usage()
		os.Exit(2)
	}
	if *apply {
		if err := runUpgrade(*input, *data, *endpoint); err != nil {
			log.Fatal(err)
		}
		fmt.Printf("Places cleared. Original ledger and place directories archived with suffix %s.\n", backupSuffix)
		return
	}
	count, err := wipePlaces(*input, *output)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Printf("Verified %s with %d place ownerships removed. The source ledger is unchanged.\n", *output, count)
}
