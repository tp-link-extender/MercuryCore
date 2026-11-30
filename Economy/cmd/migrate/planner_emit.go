package main

import (
	pkgplanner "Economy/internal/planner"
	"Economy/ledger"
	"fmt"
	"slices"
)

func emitFinalBalances(p *pkgplanner.Planner, d *migrationData) error {
	// Final currency balances.
	for _, user := range d.sortedBalanceUsers() {
		units := d.balancesMicro[user] / microPerUnit
		if units == 0 {
			continue
		}

		if err := p.Emit("balance", ledger.Transfer{
			{
				Owner: ledger.User{
					Id: user,
				},
			},
			{
				Items: ledger.Items{
					Many: ledger.ItemsMany{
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

func emitPlacesAndGroups(p *pkgplanner.Planner, d *migrationData) error {
	// Places and groups.
	for _, id := range d.sortedPlaceIDs() {
		owner, ok := d.placeOwner(id)
		if !ok {
			return fmt.Errorf("place %d has no owner", id)
		}

		if err := p.Emit("place", ledger.Transfer{
			{
				Owner: ledger.User{
					Id: owner,
				},
			},
			{
				Items: ledger.Items{
					One: ledger.ItemsOne{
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

		if err := p.Emit("group", ledger.Transfer{
			{
				Owner: ledger.User{
					Id: owner,
				},
			},
			{
				Items: ledger.Items{
					One: ledger.ItemsOne{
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

func emitPackageSources(p *pkgplanner.Planner, d *migrationData, order []uint32) error {
	// Package sources first, parents before children, so nested sources have an owner to move into.
	for _, pkg := range order {
		src := ledger.PackageSource{
			Id: pkg,
		}

		if parent, nested := d.packageParent(pkg); nested {
			if err := p.Emit("packageSource", ledger.Transfer{
				{
					Owner: ledger.PackageSource{
						Id: parent,
					},
				},
				{
					Items: ledger.Items{
						One: ledger.ItemsOne{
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

		if err := p.Emit("packageSource", ledger.Transfer{
			{
				Owner: ledger.User{
					Id: owner,
				},
			},
			{
				Items: ledger.Items{
					One: ledger.ItemsOne{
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

		if err := p.Emit("assetSource", ledger.Transfer{
			{
				Owner: ledger.User{
					Id: owner,
				},
			},
			{
				Items: ledger.Items{
					One: ledger.ItemsOne{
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

func emitPackageChildSources(p *pkgplanner.Planner, d *migrationData, order []uint32) error {
	// Sources for normal assets contained in packages.
	for _, pkg := range order {
		children := append([]uint32(nil), d.children[pkg]...)

		slices.Sort(children)

		for _, child := range children {
			if d.assets[child].Type == 32 {
				continue
			}

			if err := p.Emit("packageChildSource", ledger.Transfer{
				{
					Owner: ledger.PackageSource{
						Id: pkg,
					},
				},
				{
					Items: ledger.Items{
						One: ledger.ItemsOne{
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
			if err := p.Emit("assetOwner", ledger.Transfer{
				{
					Owner: src,
					Items: ledger.Items{
						One: ledger.ItemsOne{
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

func emitPackageOwnersAndChildren(p *pkgplanner.Planner, d *migrationData, order []uint32) error {
	// Packages and their child asset items.
	for _, pkg := range order {
		src := ledger.PackageSource{
			Id: pkg,
		}

		for _, owner := range sortedUsers(d.owners[pkg]) {
			if err := p.Emit("packageOwner", ledger.Transfer{
				{
					Owner: src,
					Items: ledger.Items{
						One: ledger.ItemsOne{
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
				if err := p.Emit("packageChildOwner", ledger.Transfer{
					{
						Owner: src,
						Items: ledger.Items{
							One: ledger.ItemsOne{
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
