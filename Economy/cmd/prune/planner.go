package main

import (
	pkgplanner "Economy/internal/planner"
	"Economy/ledger"
	"sort"
)

func sortedStringKeys[V any](m map[string]V) []string {
	out := make([]string, 0, len(m))

	for key := range m {
		out = append(out, key)
	}

	sort.Strings(out)

	return out
}

func applyPlan(p *pkgplanner.Planner, plan *prunePlan) error {
	for _, currency := range sortedUint32Keys(plan.balances) {
		users := plan.balances[currency]

		for _, user := range sortedStringKeys(users) {
			qty := users[user]
			if qty == 0 {
				continue
			}

			if err := p.Emit("balance", ledger.Transfer{
				{
					Items: ledger.Items{
						Many: ledger.ItemsMany{
							ledger.Currency{
								Id: currency,
							}: ledger.Quantity(qty),
						},
					},
				},
				{
					Owner: ledger.User{
						Id: user,
					},
				},
			}); err != nil {
				return err
			}
		}
	}

	for _, id := range sortedUint32Keys(plan.places) {
		if err := p.Emit("place", ledger.Transfer{
			{
				Owner: ledger.User{
					Id: plan.places[id],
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

	for _, id := range sortedStringKeys(plan.groups) {
		if err := p.Emit("group", ledger.Transfer{
			{
				Owner: ledger.User{
					Id: plan.groups[id],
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

	for _, id := range sortedUint32Keys(plan.sources) {
		switch source := plan.sources[id]; source.Kind {
		case sourceUnlimited:
			if err := p.Emit("unlimitedSource", ledger.Transfer{
				{
					Owner: ledger.User{
						Id: source.Owner,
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
		case sourceLimited:
			limitedSource := ledger.LimitedSource{
				Id: id,
			}

			if err := p.Emit("limitedSource", ledger.Transfer{
				{
					Owner: ledger.User{
						Id: source.Owner,
					},
				},
				{
					Items: ledger.Items{
						One: ledger.ItemsOne{
							limitedSource: {},
						},
					},
				},
			}); err != nil {
				return err
			}

			total := plan.limitedStock[id]

			for _, qty := range plan.itemsMany[id] {
				total += qty
			}

			if total > 0 {
				if err := p.Emit("limitedStock", ledger.Transfer{
					{
						Items: ledger.Items{
							Many: ledger.ItemsMany{
								ledger.LimitedAsset{
									Id: id,
								}: ledger.Quantity(total),
							},
						},
					},
					{
						Owner: limitedSource,
					},
				}); err != nil {
					return err
				}
			}
		}
	}

	for _, id := range sortedUint32Keys(plan.itemsOne) {
		for _, user := range sortedStringKeys(plan.itemsOne[id]) {
			if err := p.Emit("unlimitedItem", ledger.Transfer{
				{
					Owner: ledger.UnlimitedSource{
						Id: id,
					},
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
						Id: user,
					},
				},
			}); err != nil {
				return err
			}
		}
	}

	for _, id := range sortedUint32Keys(plan.itemsMany) {
		for _, user := range sortedStringKeys(plan.itemsMany[id]) {
			qty := plan.itemsMany[id][user]
			if qty == 0 {
				continue
			}

			if err := p.Emit("limitedItem", ledger.Transfer{
				{
					Owner: ledger.LimitedSource{
						Id: id,
					},
					Items: ledger.Items{
						Many: ledger.ItemsMany{
							ledger.LimitedAsset{
								Id: id,
							}: ledger.Quantity(qty),
						},
					},
				},
				{
					Owner: ledger.User{
						Id: user,
					},
				},
			}); err != nil {
				return err
			}
		}
	}

	return p.Flush()
}
