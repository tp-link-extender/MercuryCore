package surreal

import (
	"flag"
	"time"
)

// Options are the connection flags which the administrative commands share.
type Options struct {
	URL, Namespace, Database, User, Pass string
}

// Flags registers the connection flags, to be read once the flags are parsed.
func (o *Options) Flags() {
	flag.StringVar(&o.URL, "surreal", "http://localhost:8000", "SurrealDB HTTP endpoint")
	flag.StringVar(&o.Namespace, "namespace", "main", "SurrealDB namespace")
	flag.StringVar(&o.Database, "database", "main", "SurrealDB database")
	flag.StringVar(&o.User, "surreal-user", DefaultUser(), "SurrealDB username; root signs in as the root user, anything else as a user of --namespace/--database (default from DATABASE_USER)")
	flag.StringVar(&o.Pass, "surreal-pass", "", "SurrealDB password (default from DATABASE_PASSWORD, or DATABASE_ROOT_PASSWORD for root)")
}

// Connect signs in to SurrealDB, applying timeout to each request.
func (o Options) Connect(timeout time.Duration) (*Client, error) {
	return NewWithTimeout(o.URL, o.Namespace, o.Database, o.User, Password(o.User, o.Pass), timeout)
}
