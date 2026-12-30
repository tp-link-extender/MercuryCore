package ledger

//go:generate go run ../cmd/tsgen -src types.go -out ../client/types.gen.ts
import (
	"encoding/binary"
	"fmt"
	"io"
)

type (
	Item interface {
		String() string
		// only used for serialisation atm
		Type() Type
	}

	NumericItem interface {
		Item
		// only used for serialisation atm
		// also uint32 because if anything bigger than that is needed then string IDs should be used instead
		// as for negative IDs......... lmao
		ID() uint32
	}

	StringItem interface {
		Item
		// only used for serialisation atm
		ID() string
	}

	CanOwnOne interface {
		Item
		CanOwnOne()
	}

	CanOwnMany interface {
		Item
		CanOwnMany()
	}

	Mintable interface {
		Item
		Mintable()
	}

	Owner interface {
		Item
		Owner()
	}

	Source interface {
		NumericItem
		Owner
		Source()
	}

	Currency struct {
		Id uint32
	}

	// A LimitedAsset is only issued by its source, so the source's opening stock has to be minted alongside it.
	LimitedAsset struct {
		Id uint32
	}

	UnlimitedAsset struct {
		Id uint32
	}

	LimitedSource struct {
		Id uint32
	}

	UnlimitedSource struct {
		Id uint32
	}

	// A Package is the bundle asset itself. It's issued by a PackageSource in the same transfer that issues the package's contents, so a buyer never has a package without its components.
	Package struct {
		Id uint32
	}

	// A PackageSource creates a Package and holds the sources for everything inside it, so it can reissue the whole bundle indefinitely. It is an ordinary source as far as the ledger is concerned: the only thing that makes it special is that its inventory contains other sources.
	PackageSource struct {
		Id uint32
	}

	Place struct {
		id uint32
	}

	User struct {
		Id string
	}

	Group struct {
		id string
	}

	Type uint8
)

const (
	// number ID types

	// zillion pound mistake
	TypeNil Type = iota
	TypeCurrency
	TypeLimitedAsset
	TypeUnlimitedAsset
	TypeLimitedSource
	TypeUnlimitedSource
	TypePlace
	// string ID types
	TypeUser
	TypeGroup
	// appended after the original types, because these byte values are persisted in every transfer in the ledger and shifting them would corrupt existing data
	TypePackage
	TypePackageSource
)

var (
	_ NumericItem = Currency{}
	_ CanOwnMany = Currency{}
	_ Mintable = Currency{}
	_ NumericItem = LimitedAsset{}
	_ CanOwnMany = LimitedAsset{}
	_ Mintable = LimitedAsset{}
	_ NumericItem = UnlimitedAsset{}
	_ CanOwnOne = UnlimitedAsset{}
	// func (LimitedSource) Single()    {}
	_ NumericItem = LimitedSource{}
	_ CanOwnOne = LimitedSource{}
	_ Mintable = LimitedSource{}
	_ Owner = LimitedSource{}
	_ Source = LimitedSource{}
	// func (UnlimitedSource) Single()    {}
	_ NumericItem = UnlimitedSource{}
	_ CanOwnOne = UnlimitedSource{}
	_ Mintable = UnlimitedSource{}
	_ Owner = UnlimitedSource{}
	_ Source = UnlimitedSource{}
	_ NumericItem = Package{}
	_ CanOwnOne = Package{}
	_ NumericItem = PackageSource{}
	_ CanOwnOne = PackageSource{}
	_ Mintable = PackageSource{}
	_ Owner = PackageSource{}
	_ Source = PackageSource{}
	// func (Place) Single()    {}
	_ NumericItem = Place{}
	_ CanOwnOne = Place{}
	_ Mintable = Place{}
	_ StringItem = User{}
	_ Owner = User{}
	// func (Group) Single()    {}
	_ StringItem = Group{}
	_ CanOwnOne = Group{}
	_ Mintable = Group{}
	_ Owner = Group{}
)

func (Currency) CanOwnMany() {}

func (c Currency) ID() uint32 {
	return c.Id
}

func (Currency) Mintable() {}

func (c Currency) String() string {
	return fmt.Sprintf("currency(%d)", c.Id)
}

func (Currency) Type() Type {
	return TypeCurrency
}

func (Group) CanOwnOne() {}

func (g Group) ID() string {
	return g.id
}

func (Group) Mintable() {}
func (Group) Owner() {}

func (g Group) String() string {
	return fmt.Sprintf("group(%s)", g.id)
}

func (Group) Type() Type {
	return TypeGroup
}

func IsMintable(i Item) bool {
	_, ok := i.(Mintable)

	return ok
}

func (LimitedAsset) CanOwnMany() {}

func (a LimitedAsset) ID() uint32 {
	return a.Id
}

// Mintable because a limited asset can only ever come from a limited source, so the source's opening stock has to be minted alongside it – there's no later transfer that could top it up.
// Nothing but CreateLimitedSource ever constructs such a transfer, so this doesn't hand callers a mint.
func (LimitedAsset) Mintable() {}

func (a LimitedAsset) String() string {
	return fmt.Sprintf("limited-asset(%d)", a.Id)
}

func (LimitedAsset) Type() Type {
	return TypeLimitedAsset
}

func (LimitedSource) CanOwnOne() {}

func (s LimitedSource) Create() LimitedAsset {
	return LimitedAsset(s)
}

func (s LimitedSource) ID() uint32 {
	return s.Id
}

func (LimitedSource) Mintable() {}
func (LimitedSource) Owner() {}
func (LimitedSource) Source() {}

func (s LimitedSource) String() string {
	return fmt.Sprintf("limited-source(%d)", s.Id)
}

func (LimitedSource) Type() Type {
	return TypeLimitedSource
}

// NewGroup builds a Group with an exact ID, for importing existing database-backed groups.
func NewGroup(id string) Group {
	return {
		id: id,
	}
}

// NewPlace builds a Place with an exact ID, for importing existing database-backed places.
func NewPlace(id uint32) Place {
	return {
		id: id,
	}
}

func (Package) CanOwnOne() {}

func (p Package) ID() uint32 {
	return p.Id
}

func (p Package) String() string {
	return fmt.Sprintf("package(%d)", p.Id)
}

func (Package) Type() Type {
	return TypePackage
}

func (PackageSource) CanOwnOne() {}

func (s PackageSource) Create() Package {
	return Package(s)
}

// CreateSource returns the source that issues this package. A package source holding this is what grants the right to reissue the package, so nesting a package means passing this source along.
func (s PackageSource) CreateSource() PackageSource {
	return s
}

func (s PackageSource) ID() uint32 {
	return s.Id
}

func (PackageSource) Mintable() {}
func (PackageSource) Owner() {}
func (PackageSource) Source() {}

func (s PackageSource) String() string {
	return fmt.Sprintf("package-source(%d)", s.Id)
}

func (PackageSource) Type() Type {
	return TypePackageSource
}

func (Place) CanOwnOne() {}

func (p Place) ID() uint32 {
	return p.id
}

func (Place) Mintable() {}

func (p Place) String() string {
	return fmt.Sprintf("place(%d)", p.id)
}

func (Place) Type() Type {
	return TypePlace
}

func RandGroup() Group {
	return {
		id: RandStringId(),
	}
}

func RandLimitedSource() LimitedSource {
	return {
		Id: RandNumericId(),
	}
}

func RandPackageSource() PackageSource {
	return {
		Id: RandNumericId(),
	}
}

func RandPlace() Place {
	return {
		id: RandNumericId(),
	}
}

func RandUnlimitedSource() UnlimitedSource {
	return {
		Id: RandNumericId(),
	}
}

func (UnlimitedAsset) CanOwnOne() {}

func (a UnlimitedAsset) ID() uint32 {
	return a.Id
}

func (a UnlimitedAsset) String() string {
	return fmt.Sprintf("unlimited-asset(%d)", a.Id)
}

func (UnlimitedAsset) Type() Type {
	return TypeUnlimitedAsset
}

func (UnlimitedSource) CanOwnOne() {}

func (s UnlimitedSource) Create() UnlimitedAsset {
	return UnlimitedAsset(s)
}

func (s UnlimitedSource) ID() uint32 {
	return s.Id
}

func (UnlimitedSource) Mintable() {}
func (UnlimitedSource) Owner() {}
func (UnlimitedSource) Source() {}

func (s UnlimitedSource) String() string {
	return fmt.Sprintf("unlimited-source(%d)", s.Id)
}

func (UnlimitedSource) Type() Type {
	return TypeUnlimitedSource
}

func (u User) ID() string {
	return u.Id
}

func (User) Owner() {}

func (u User) String() string {
	return fmt.Sprintf("user(%s)", u.Id)
}

func (User) Type() Type {
	return TypeUser
}

func readByte(r io.Reader) (byte, error) {
	var b [1]byte

	if _, err := io.ReadFull(r, b[:]); err != nil {
		return 0, err
	}

	return b[0], nil
}

func DeserialiseItem(r io.Reader) (Item, error) {
	tb, err := readByte(r)
	if err != nil {
		return nil, fmt.Errorf("read type: %w", err)
	}

	t := Type(tb)
	if t == TypeNil {
		return nil, nil
	}

	if t == TypeUser || t == TypeGroup {
		lb, err := readByte(r)
		if err != nil {
			return nil, fmt.Errorf("read string id length: %w", err)
		}

		idbuf := make([]byte, lb)

		if _, err := io.ReadFull(r, idbuf); err != nil {
			return nil, fmt.Errorf("read string id: %w", err)
		}

		id := string(idbuf)

		if t == TypeUser {
			return User{
				Id: id,
			}, nil
		}

		return Group{
			id: id,
		}, nil
	}

	var idbuf [4]byte

	if _, err := io.ReadFull(r, idbuf[:]); err != nil {
		return nil, fmt.Errorf("read numeric id: %w", err)
	}

	switch id := binary.BigEndian.Uint32(idbuf[:]); t {
	case TypeCurrency:
		return Currency{
			Id: id,
		}, nil
	case TypeLimitedAsset:
		return LimitedAsset{
			Id: id,
		}, nil
	case TypeUnlimitedAsset:
		return UnlimitedAsset{
			Id: id,
		}, nil
	case TypeLimitedSource:
		return LimitedSource{
			Id: id,
		}, nil
	case TypeUnlimitedSource:
		return UnlimitedSource{
			Id: id,
		}, nil
	case TypePlace:
		return Place{
			id: id,
		}, nil
	case TypePackage:
		return Package{
			Id: id,
		}, nil
	case TypePackageSource:
		return PackageSource{
			Id: id,
		}, nil
	}

	return nil, fmt.Errorf("unknown Type: %d", t)
}
