package main

import (
	. "Economy/ledger"
	"bytes"
	"crypto/sha256"
	"crypto/subtle"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	c "github.com/TwiN/go-color"
)

type (
	CustomResponseWriter struct {
		http.ResponseWriter

		statusCode int
	}

	EconomyServer struct {
		*Economy
	}
)

const (
	maxRequestBodyBytes = 1 << 20 // 1 MiB
	maxHistoryEntries = 1000
	bearerPrefix = "Bearer "
	minKeyLength = 16

	// logTimeFormat is the timestamp layout every Economy service log line uses, matching the Orbiter: 2026-12-08 22:09:11
	logTimeFormat = "2006-01-02 15:04:05"
)

// Keys shipped in example files, which must never be accepted as real keys
var placeholderKeys = map[string]struct{}{
	"change-me": {},
	"change-me-to-a-long-random-key": {},
	"password": {},
	"replace-me-with-a-long-random-key": {},
}

func (w *CustomResponseWriter) WriteHeader(code int) {
	w.statusCode = code

	w.ResponseWriter.WriteHeader(code)
}

func colourCode(cs int) string {
	scs := strconv.Itoa(cs)

	if cs >= 500 {
		return c.InRed(scs)
	}

	if cs >= 400 {
		return c.InYellow(scs)
	}

	return c.InGreen(scs)
}

// logLine prints one timestamped service log line
func logLine(txt string) {
	fmt.Printf("%s %s\n", time.Now().Format(logTimeFormat), txt)
}

func loggingHandler(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		t := time.Now().Format(logTimeFormat)

		bodyBytes, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxRequestBodyBytes))
		if err != nil {
			status := http.StatusBadRequest

			if _, ok := errors.AsType[*http.MaxBytesError](err); ok {
				status = http.StatusRequestEntityTooLarge
			}

			crw := &CustomResponseWriter{
				ResponseWriter: w,
				statusCode: status,
			}

			http.Error(crw, http.StatusText(status), status)
			fmt.Printf("%s %s %s\n", c.InGray(t), colourCode(status), c.InBlue(r.URL.Path))
			logLine(c.InRed(fmt.Sprintf("Failed to read request body: %v", err)))

			return
		}

		// The body is read so MaxBytesReader can enforce the limit, then handed back to the handler from memory. It is not logged: a 1 MiB body would become several MiB of log text, and bodies contain user and asset ids
		r.Body = io.NopCloser(bytes.NewReader(bodyBytes))
		crw := &CustomResponseWriter{
			ResponseWriter: w,
			statusCode: http.StatusOK,
		}

		next.ServeHTTP(crw, r)

		cs := crw.statusCode
		code := colourCode(cs)

		fmt.Printf("%s %s %s\n", c.InGray(t), code, c.InBlue(r.URL.Path))
	})
}

// requireEconomyKey rejects every request that doesn't carry the shared secret.
// Digests are compared instead of raw keys so the comparison is constant time and doesn't leak the key's length.
func requireEconomyKey(key string, next http.Handler) http.Handler {
	expected := sha256.Sum256([]byte(key))

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token, ok := strings.CutPrefix(r.Header.Get("Authorization"), bearerPrefix)
		if ok {
			supplied := sha256.Sum256([]byte(token))
			ok = subtle.ConstantTimeCompare(supplied[:], expected[:]) == 1
		}

		if !ok {
			w.Header().Set("WWW-Authenticate", `Bearer realm="economy"`)
			http.Error(w, "Unauthorised", http.StatusUnauthorized)

			return
		}

		next.ServeHTTP(w, r)
	})
}

// usableKey reports whether a configured key is long enough and isn't an example value.
func usableKey(key string) bool {
	// checked first, as some entries are long enough to pass the length check
	if _, placeholder := placeholderKeys[key]; placeholder {
		return false
	}

	return len(key) >= minKeyLength
}

func main() {
	const clothingUploadPrice = 10

	dbPath := flag.String("db", "mydb.db", "path to the ledger database")
	addr := flag.String("addr", "127.0.0.1:2009", "address to listen on")

	flag.Parse()

	key := os.Getenv("ECONOMY_KEY")
	if key == "" {
		logLine(c.InRed("ECONOMY_KEY is not set. Set it to the same value as the Site's ECONOMY_KEY."))
		os.Exit(1)
	}

	if !usableKey(key) {
		logLine(c.InRed(fmt.Sprintf("ECONOMY_KEY must be at least %d characters and not an example value. Generate one with `openssl rand -hex 32` and set it to the same value as the Site's ECONOMY_KEY.", minKeyLength)))
		os.Exit(1)
	}

	l, err := NewLedger(*dbPath)
	if err != nil {
		panic(err)
	}

	defer l.Close()

	logLine("Database opened successfully")
	fmt.Println()

	e := NewEconomy(l, 10, 10, 100, clothingUploadPrice, 10, 10, time.Hour*12)

	if history, err := e.TransferHistory(10); err == nil {
		logLine("Recent transfer history:")

		for _, t := range history {
			fmt.Printf("- %s\n", t.Transfer)
		}

		fmt.Println()
	} else {
		logLine(fmt.Sprintf("Error fetching transfer history: %v", err))
	}

	registerRoutes(http.DefaultServeMux, &EconomyServer{e})
	logLine(c.InGreen(fmt.Sprintf("~ Economy service is up on %s (ledger %s) ~", *addr, *dbPath))) // 03/Jan/2009 Chancellor on brink of second bailout for banks

	// Explicit timeouts stop a client holding connections open, which the default server allows

	server := &http.Server{
		Addr: *addr,
		Handler: requireEconomyKey(key, loggingHandler(http.DefaultServeMux)),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout: 30 * time.Second,
		WriteTimeout: 60 * time.Second,
		IdleTimeout: 2 * time.Minute,
		MaxHeaderBytes: 1 << 20,
	}

	if err := server.ListenAndServe(); err != nil {
		logLine(c.InRed("Failed to start server: " + err.Error()))
		os.Exit(1)
	}
}
