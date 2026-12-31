package main

import pkgplanner "Economy/internal/planner"

// Component sources belong to the outer package's owner, even when a legacy child names a different author.
func includeCreatorCopies(d *migrationData, order []uint32) {
	creators := make(map[uint32]string, len(d.assets))
	for id := range d.assets {
		if !d.isChild(id) {
			creators[id], _ = d.sourceOwner(id)
		}
	}

	// packageOrder visits each parent before its children.
	for _, pkg := range order {
		for _, child := range d.children[pkg] {
			creators[child] = creators[pkg]
		}
	}

	for id, creator := range creators {
		if d.owners[id] == nil {
			d.owners[id] = make(map[string]struct{})
		}
		d.owners[id][creator] = struct{}{}
	}
}

func plan(p *pkgplanner.Planner, d *migrationData) error {
	if err := emitFinalBalances(p, d); err != nil {
		return err
	}

	if err := emitPlacesAndGroups(p, d); err != nil {
		return err
	}

	order, err := d.packageOrder()
	if err != nil {
		return err
	}

	if err := emitPackageSources(p, d, order); err != nil {
		return err
	}

	if err := emitStandaloneAssetSources(p, d); err != nil {
		return err
	}

	if err := emitPackageChildSources(p, d, order); err != nil {
		return err
	}

	includeCreatorCopies(d, order)
	if err := emitAssetOwners(p, d); err != nil {
		return err
	}

	if err := emitPackageOwnersAndChildren(p, d, order); err != nil {
		return err
	}

	return p.Flush()
}
