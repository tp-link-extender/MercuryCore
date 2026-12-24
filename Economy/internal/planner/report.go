package planner

import (
	"encoding/json"
	"fmt"
	"os"
)

// Outcome is the part of a command's report that says how the run went. Reports embed it.
type Outcome struct {
	Warnings []string `json:"warnings,omitempty"`
	Errors []string `json:"errors,omitempty"`
	Verification []string `json:"verification,omitempty"`
}

// Fail records an error in the report and returns it, so it can be returned directly.
func (o *Outcome) Fail(err error) error {
	o.Errors = append(o.Errors, err.Error())

	return err
}

// WriteJSON writes v to path, readable only by its owner.
func WriteJSON(path string, v any) error {
	data, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return err
	}

	return os.WriteFile(path, append(data, '\n'), 0o600)
}

// Finish writes the report to path, unless that is empty, and prints its warnings and errors.
func (o *Outcome) Finish(path string, report any) {
	if path != "" {
		if err := WriteJSON(path, report); err != nil {
			fmt.Fprintf(os.Stderr, "write report: %v\n", err)
		}
	}

	for _, warning := range o.Warnings {
		fmt.Fprintf(os.Stderr, "warning: %s\n", warning)
	}

	for _, err := range o.Errors {
		fmt.Fprintf(os.Stderr, "error: %s\n", err)
	}
}
