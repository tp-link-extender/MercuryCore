package main

import pkgplanner "Economy/internal/planner"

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

	if err := emitAssetOwners(p, d); err != nil {
		return err
	}

	if err := emitPackageOwnersAndChildren(p, d, order); err != nil {
		return err
	}

	return p.Flush()
}
