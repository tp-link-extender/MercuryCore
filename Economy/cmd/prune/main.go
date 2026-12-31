package main

import (
	"flag"
	"fmt"
	"maps"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	pkgplanner "Economy/internal/planner"
	sdb "Economy/internal/surreal"
	"Economy/ledger"

	bolt "go.etcd.io/bbolt"
)

type options struct {
	db, out, report, removeTypes, assetsDir, thumbnailsDir string
	dryRun, force, skipLedger, skipSite, skipFiles, dropOrphans, keepOrphans bool
	surrealTimeout time.Duration
	batchSize int
	surreal sdb.Options
}

func countReason(assets []removedAsset, reason string) (n int) {
	for _, asset := range assets {
		if asset.Reason == reason {
			n++
		}
	}

	return
}

func fail(err error) {
	fmt.Fprintln(os.Stderr, err)
	os.Exit(2)
}

func parseTypes(value string) (map[int]struct{}, error) {
	out := make(map[int]struct{})

	for part := range strings.SplitSeq(value, ",") {
		part = strings.TrimSpace(part)

		if part == "" {
			continue
		}

		n, err := strconv.Atoi(part)
		if err != nil {
			return nil, fmt.Errorf("invalid asset type %q: %w", part, err)
		}

		out[n] = {}
	}

	if len(out) == 0 {
		return nil, fmt.Errorf("--remove-types must contain at least one type")
	}

	return out, nil
}

func printSummary(rep *report, o options) {
	fmt.Printf("removed %d assets (%d packages, %d package children, %d orphan images)\n", rep.Counts["removed"], countReason(rep.Removed, "package"), rep.Counts["packageChildren"], len(rep.OrphanImages))
	fmt.Printf("retained %d assets; ledger balances %d -> %d (burned %d, moved %d)\n", rep.Counts["retainedAssets"], rep.Ledger.BalancesBefore, rep.Ledger.BalancesAfter, rep.Ledger.PackageCurrencyBurned, rep.Ledger.SourceCurrencyMoved)

	if rep.Ledger.Transfers > 0 {
		fmt.Printf("pruned ledger: %d transfers\n", rep.Ledger.Transfers)
	}

	if rep.Site.Committed {
		if rep.Files.Skipped {
			fmt.Println("site cleanup committed; files skipped")
		} else {
			fmt.Printf("site cleanup committed; files deleted %d, missing %d\n", len(rep.Files.Deleted), len(rep.Files.Missing))
		}
	} else if rep.DryRun {
		fmt.Printf("dry run: %d files would be deleted, %d missing\n", len(rep.Files.Planned), len(rep.Files.Missing))
	}

	if o.report != "" {
		fmt.Printf("report: %s\n", o.report)
	}
}

// Keep the input locked throughout pruning. Even opening an old ledger can write upgrades, so only open a private copy for normal ledger operations.
func openPruneInput(path string) (*ledger.Ledger, func(), error) {
	input, err := bolt.Open(path, 0o600, {ReadOnly: true, Timeout: 10 * time.Second})
	if err != nil {
		return nil, nil, err
	}

	dir, err := os.MkdirTemp("", "economy-prune-*")
	if err != nil {
		input.Close()
		return nil, nil, err
	}

	snapshot := filepath.Join(dir, "input.db")
	cleanup := func() {
		os.Remove(snapshot)
		os.Remove(dir)
		input.Close()
	}
	if err := input.View(func(tx *bolt.Tx) error {
		return tx.CopyFile(snapshot, 0o600)
	}); err != nil {
		cleanup()
		return nil, nil, err
	}

	led, err := ledger.NewLedger(snapshot)
	if err != nil {
		cleanup()
		return nil, nil, err
	}

	return led, func() {
		led.Close()
		cleanup()
	}, nil
}

func run(o options, removeTypes map[int]struct{}, rep *report) error {
	client, err := o.surreal.Connect(o.surrealTimeout)
	if err != nil {
		return rep.Fail(err)
	}

	defer client.Close()

	tables, err := loadTables(client)
	if err != nil {
		return rep.Fail(err)
	}

	assets, err := loadAssets(client)
	if err != nil {
		return rep.Fail(err)
	}

	packageChildren, err := loadPackageChildren(client, tables)
	if err != nil {
		return rep.Fail(err)
	}

	led, closeInput, err := openPruneInput(o.db)
	if err != nil {
		return rep.Fail(fmt.Errorf("open ledger: %w", err))
	}

	defer closeInput()

	var orphanImagesFn func([]uint32) ([]uint32, error)

	if !o.skipSite && !o.keepOrphans {
		orphanImagesFn = func(primary []uint32) ([]uint32, error) {
			return loadOrphanImages(client, tables, primary)
		}
	}

	plan, err := buildPlan(led, assets, packageChildren, removeTypes, o.dropOrphans, orphanImagesFn)
	if err != nil {
		return rep.Fail(err)
	}

	rep.Warnings = append(rep.Warnings, plan.warnings...)
	rep.OrphanImages = plan.orphanImages
	rep.Counts["removed"] = len(plan.removed)
	rep.Counts["packageChildren"] = plan.packageChildren
	rep.Counts["retainedAssets"] = plan.retainedAssets
	rep.Counts["sources"] = len(plan.sources)
	rep.Counts["itemsOne"] = len(plan.itemsOne)
	rep.Counts["itemsMany"] = len(plan.itemsMany)

	for id := range plan.removed {
		asset := plan.removed[id]
		rep.Removed = append(rep.Removed, asset)
	}

	sort.Slice(rep.Removed, func(i, j int) bool {
		return rep.Removed[i].ID < rep.Removed[j].ID
	})

	if len(plan.removed) == 0 {
		rep.Warnings = append(rep.Warnings, "no matching assets found; nothing to prune")

		return nil
	}

	rep.Ledger.BalancesBefore = plan.totalBalances() + plan.totalBurned()
	rep.Ledger.BalancesAfter = plan.totalBalances()
	rep.Ledger.SourceCurrencyMoved = plan.totalMoved()
	rep.Ledger.PackageCurrencyBurned = plan.totalPackageBurned()

	if !o.skipLedger {
		out := o.out

		var removeOut bool

		if o.dryRun {
			var err error

			out, err = pkgplanner.TempOut("economy-prune-*.db")
			if err != nil {
				return rep.Fail(err)
			}

			removeOut = true
		} else {
			if err := os.Remove(out); err != nil && !os.IsNotExist(err) {
				return rep.Fail(fmt.Errorf("remove existing output: %w", err))
			}
		}

		built, err := pkgplanner.Build(out, o.batchSize, "prune", func(p *pkgplanner.Planner) error {
			return applyPlan(p, plan)
		}, func(path string) []string {
			return verifyPlan(path, plan)
		})
		if err != nil {
			return rep.Fail(err)
		}

		maps.Copy(rep.Ledger.Counts, built.Counts)

		rep.Ledger.Transfers = built.Total
		rep.Verification = built.Verification

		if len(built.Verification) > 0 {
			rep.Errors = append(rep.Errors, built.Verification...)

			return fmt.Errorf("pruned ledger verification failed with %d errors", len(built.Verification))
		}

		if removeOut {
			os.Remove(out)
			fmt.Println("pruned ledger passed verification; no ledger was written")
		} else {
			rep.OutputLedger = out

			fmt.Printf("wrote pruned ledger %s (%d transfers)\n", out, rep.Ledger.Transfers)
		}
	}

	if o.skipSite {
		rep.Site.Skipped = true
		rep.Files.Skipped = true

		return nil
	}

	removedIDs := plan.removedIDs()
	removedIDStrings := plan.removedIDStrings()

	commentIDs, err := loadCommentIDs(client, removedIDs, removedIDStrings)
	if err != nil {
		return rep.Fail(err)
	}

	before, err := siteCounts(client, tables, removedIDs, removedIDStrings, commentIDs, plan.orphanImages)
	if err != nil {
		return rep.Fail(err)
	}

	rep.Site.Before = before

	if o.dryRun {
		rep.Files = deleteFiles(removedIDs, o.assetsDir, o.thumbnailsDir, true)

		return nil
	}

	if err := applySite(client, tables, removedIDs, removedIDStrings, commentIDs, plan.orphanImages); err != nil {
		return rep.Fail(fmt.Errorf("apply SurrealDB cleanup (try a larger --surreal-timeout for a large database): %w", err))
	}

	rep.Site.Committed = true

	after, err := siteCounts(client, tables, removedIDs, removedIDStrings, commentIDs, plan.orphanImages)
	if err != nil {
		return rep.Fail(err)
	}

	rep.Site.After = after

	if o.skipFiles {
		rep.Files.Skipped = true

		return nil
	}

	rep.Files = deleteFiles(removedIDs, o.assetsDir, o.thumbnailsDir, false)

	if len(rep.Files.Errors) > 0 {
		return fmt.Errorf("database cleanup committed, but some files could not be removed")
	}

	return nil
}

func sortedInts(set map[int]struct{}) []int {
	out := make([]int, 0, len(set))

	for n := range set {
		out = append(out, n)
	}

	sort.Ints(out)

	return out
}

func main() {
	var o options

	flag.StringVar(&o.db, "db", "mydb.db", "path to the current ledger database")
	flag.StringVar(&o.out, "out", "", "path for the pruned ledger database")
	flag.StringVar(&o.report, "report", "prune-report.json", "path for the JSON report")
	o.surreal.Flags()
	flag.DurationVar(&o.surrealTimeout, "surreal-timeout", 5*time.Minute, "timeout for each SurrealDB HTTP request; 0 disables it")
	flag.StringVar(&o.removeTypes, "remove-types", "8,18,19,32", "comma-separated asset types to remove; packages (32) are always removed")
	flag.StringVar(&o.assetsDir, "assets-dir", "../data/assets", "asset file directory")
	flag.StringVar(&o.thumbnailsDir, "thumbnails-dir", "../data/thumbnails", "thumbnail file directory")
	flag.BoolVar(&o.dryRun, "dry-run", false, "build a temporary ledger and report database/file changes without applying them")
	flag.BoolVar(&o.force, "force", false, "overwrite an existing output ledger")
	flag.BoolVar(&o.skipLedger, "skip-ledger", false, "do not build a pruned ledger")
	flag.BoolVar(&o.skipSite, "skip-site", false, "do not run the SurrealDB cleanup or delete files")
	flag.BoolVar(&o.skipFiles, "skip-files", false, "delete database rows but keep asset files")
	flag.BoolVar(&o.dropOrphans, "drop-orphans", false, "drop ledger items whose asset is missing from SurrealDB")
	flag.BoolVar(&o.keepOrphans, "keep-orphan-images", false, "keep image assets that are only linked to removed assets")
	flag.IntVar(&o.batchSize, "batch-size", 500, "transfers per ledger import batch")
	flag.Parse()

	removeTypes, err := parseTypes(o.removeTypes)
	if err != nil {
		fail(err)
	}

	removeTypes[32] = {}

	if o.skipLedger && o.skipSite {
		fail(fmt.Errorf("--skip-ledger and --skip-site leave nothing to do"))
	}

	if o.batchSize <= 0 {
		fail(fmt.Errorf("--batch-size must be positive"))
	}

	if !o.dryRun && !o.skipLedger {
		if o.out == "" {
			fail(fmt.Errorf("--out is required unless --dry-run or --skip-ledger is used"))
		}

		dbAbs, err := filepath.Abs(o.db)
		if err != nil {
			fail(err)
		}

		outAbs, err := filepath.Abs(o.out)
		if err != nil {
			fail(err)
		}

		if dbAbs == outAbs {
			fail(fmt.Errorf("--out must be a new ledger, not the current ledger"))
		}

		if _, err := os.Stat(o.out); err == nil && !o.force {
			fail(fmt.Errorf("output ledger %s already exists (use --force to replace it)", o.out))
		}
	}

	if o.skipSite {
		o.skipFiles = true
	}

	rep := &report{
		Version: 1,
		StartedAt: time.Now().UTC(),
		DryRun: o.dryRun,
		LedgerPath: o.db,
		RemoveTypes: sortedInts(removeTypes),
		Counts: make(map[string]int),
		Ledger: {
			Counts: make(map[string]int),
		},
	}
	err = run(o, removeTypes, rep)
	rep.FinishedAt = time.Now().UTC()

	rep.Finish(o.report, rep)

	if err != nil {
		fmt.Fprintf(os.Stderr, "prune failed: %v\n", err)
		os.Exit(1)
	}

	printSummary(rep, o)
}
