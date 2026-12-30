package main

import (
	"fmt"
	"slices"

	pkgplanner "Economy/internal/planner"
	"Economy/ledger"
)

func emitAssetOwners(p *pkgplanner.Planner, d *migrationData) error {
	// Issue asset items to their old owners.
	for _, id := range d.sortedAssetIDs() {
		if a := d.assets[id]; a.Type == 32 || d.isChild(id) {
			continue
		}

		src := ledger.UnlimitedSource{
			Id: id,
		}

		for _, owner := range sortedUsers(d.owners[id]) {
			if err := p.Emit("assetOwner", {
				{
					Owner: src,
					Items: {
						One: {
							ledger.UnlimitedAsset{
								Id: id,
							}: {},
						},
					},
				},
				{
					Owner: ledger.User{
						Id: owner,
					},
				},
			}); err != nil {
				return err
			}
		}
	}

	return nil
}

func emitFinalBalances(p *pkgplanner.Planner, d *migrationData) error {
	// Final currency balances.
	for _, user := range d.sortedBalanceUsers() {
		units := d.balancesMicro[user] / microPerUnit
		if units == 0 {
			continue
		}

		if err := p.Emit("balance", {
			{
				Owner: ledger.User{
					Id: user,
				},
			},
			{
				Items: {
					Many: {
						ledger.Currency{
							Id: 0,
						}: ledger.Quantity(units),
					},
				},
			},
		}); err != nil {
			return err
		}
	}

	return nil
}

func emitPackageChildSources(p *pkgplanner.Planner, d *migrationData, order []uint32) error {
	// Sources for normal assets contained in packages.
	for _, pkg := range order {
		children := append([]uint32(nil), d.children[pkg]...)

		slices.Sort(children)

		for _, child := range children {
			if d.assets[child].Type == 32 {
				continue
			}

			if err := p.Emit("packageChildSource", {
				{
					Owner: ledger.PackageSource{
						Id: pkg,
					},
				},
				{
					Items: {
						One: {
							ledger.UnlimitedSource{
								Id: child,
							}: {},
						},
					},
				},
			}); err != nil {
				return err
			}
		}
	}

	return nil
}

func emitPackageOwnersAndChildren(p *pkgplanner.Planner, d *migrationData, order []uint32) error {
	// Packages and their child asset items.
	for _, pkg := range order {
		src := ledger.PackageSource{
			Id: pkg,
		}

		for _, owner := range sortedUsers(d.owners[pkg]) {
			if err := p.Emit("packageOwner", {
				{
					Owner: src,
					Items: {
						One: {
							ledger.Package{
								Id: pkg,
							}: {},
						},
					},
				},
				{
					Owner: ledger.User{
						Id: owner,
					},
				},
			}); err != nil {
				return err
			}
		}

		children := append([]uint32(nil), d.children[pkg]...)

		slices.Sort(children)

		for _, child := range children {
			if d.assets[child].Type == 32 {
				continue
			}

			for _, owner := range sortedUsers(d.owners[child]) {
				if err := p.Emit("packageChildOwner", {
					{
						Owner: src,
						Items: {
							One: {
								ledger.UnlimitedAsset{
									Id: child,
								}: {},
							},
						},
					},
					{
						Owner: ledger.User{
							Id: owner,
						},
					},
				}); err != nil {
					return err
				}
			}
		}
	}

	return nil
}

func emitPackageSources(p *pkgplanner.Planner, d *migrationData, order []uint32) error {
	// Package sources first, parents before children, so nested sources have an owner to move into.
	for _, pkg := range order {
		src := ledger.PackageSource{
			Id: pkg,
		}

		if parent, nested := d.packageParent(pkg); nested {
			if err := p.Emit("packageSource", {
				{
					Owner: ledger.PackageSource{
						Id: parent,
					},
				},
				{
					Items: {
						One: {
							src: {},
						},
					},
				},
			}); err != nil {
				return err
			}

			continue
		}

		owner, ok := d.sourceOwner(pkg)
		if !ok {
			return fmt.Errorf("package %d has no source owner", pkg)
		}

		if err := p.Emit("packageSource", {
			{
				Owner: ledger.User{
					Id: owner,
				},
			},
			{
				Items: {
					One: {
						src: {},
					},
				},
			},
		}); err != nil {
			return err
		}
	}

	return nil
}

func emitPlacesAndGroups(p *pkgplanner.Planner, d *migrationData) error {
	// Places and groups.
	for _, id := range d.sortedPlaceIDs() {
		owner, ok := d.placeOwner(id)
		if !ok {
			return fmt.Errorf("place %d has no owner", id)
		}

		if err := p.Emit("place", {
			{
				Owner: ledger.User{
					Id: owner,
				},
			},
			{
				Items: {
					One: {
						ledger.NewPlace(id): {},
					},
				},
			},
		}); err != nil {
			return err
		}
	}

	for _, id := range d.sortedGroupIDs() {
		owner, ok := d.groupOwner(id)
		if !ok {
			return fmt.Errorf("group %q has no owner", id)
		}

		if err := p.Emit("group", {
			{
				Owner: ledger.User{
					Id: owner,
				},
			},
			{
				Items: {
					One: {
						ledger.NewGroup(id): {},
					},
				},
			},
		}); err != nil {
			return err
		}
	}

	return nil
}

func emitStandaloneAssetSources(p *pkgplanner.Planner, d *migrationData) error {
	// Sources for standalone assets.
	for _, id := range d.sortedAssetIDs() {
		if a := d.assets[id]; a.Type == 32 || d.isChild(id) {
			continue
		}

		owner, ok := d.sourceOwner(id)
		if !ok {
			return fmt.Errorf("asset %d has no source owner", id)
		}

		if err := p.Emit("assetSource", {
			{
				Owner: ledger.User{
					Id: owner,
				},
			},
			{
				Items: {
					One: {
						ledger.UnlimitedSource{
							Id: id,
						}: {},
					},
				},
			},
		}); err != nil {
			return err
		}
	}

	return nil
}
