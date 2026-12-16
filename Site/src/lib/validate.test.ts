import { describe, expect, test } from "bun:test"
import { plainIssues, plainMessage, successOf } from "./validate"

describe("plainMessage", () => {
	test("names the field by its label and drops the key and the value that failed", () => {
		expect(
			plainMessage(
				"_npassword must be at least length 16 (was 2)",
				"Password"
			)
		).toBe("Password must be at least 16 characters")
		expect(
			plainMessage(
				"_cnpassword must be at least length 16 (was 2)",
				"Confirm new password"
			)
		).toBe("Confirm new password must be at least 16 characters")
		expect(
			plainMessage(
				"username must be at most length 21 (was 30)",
				"Username"
			)
		).toBe("Username must be at most 21 characters")
	})

	test("reads a missing or empty value as required", () => {
		expect(plainMessage("name must be non-empty", "Name")).toBe(
			"Name is required"
		)
		expect(
			plainMessage(
				"serverPort must be a number (was undefined)",
				"Server port"
			)
		).toBe("Server port is required")
		expect(
			plainMessage("asset must be a Blob instance (was missing)", "Asset")
		).toBe("Asset is required")
	})

	test("rewrites the numeric and format constraints", () => {
		expect(
			plainMessage("price must be non-negative (was -5)", "Price")
		).toBe("Price must be 0 or more")
		expect(
			plainMessage("count must be an integer (was 1.5)", "Count")
		).toBe("Count must be a whole number")
		expect(plainMessage("n must be at most 5 (was 9)", "Players")).toBe(
			"Players must be at most 5"
		)
		expect(
			plainMessage(
				'e must be an email address (was "x")',
				"Email address"
			)
		).toBe("Email address must be a valid email address")
		expect(
			plainMessage("asset must be a Blob instance (was a number)", "File")
		).toBe("File must be a file")
	})

	test("names the field by its key when it has no label", () => {
		expect(plainMessage("username must be at least length 3 (was 1)")).toBe(
			"Username must be at least 3 characters"
		)
		expect(
			plainMessage("bannerBody must be at most length 100 (was 150)")
		).toBe("Banner body must be at most 100 characters")
		expect(plainMessage("_password must be non-empty")).toBe(
			"Password is required"
		)
	})

	test("names a nested field by its label, whatever its path", () => {
		expect(
			plainMessage(
				"children[0].name must be at least length 3 (was 1)",
				"Asset name"
			)
		).toBe("Asset name must be at least 3 characters")
	})

	test("leaves messages that are not schema messages unchanged", () => {
		expect(plainMessage("Passwords do not match", "Confirm password")).toBe(
			"Passwords do not match"
		)
		expect(plainMessage("Incorrect username or password")).toBe(
			"Incorrect username or password"
		)
		expect(plainMessage("Something is wrong")).toBe("Something is wrong")
	})

	test("keeps custom problem messages after the field name", () => {
		expect(
			plainMessage(
				"serverAddress must be a valid domain name or IP address",
				"Server IP"
			)
		).toBe("Server IP must be a valid domain name or IP address")
	})

	test("capitalises a message with no field name", () => {
		expect(plainMessage("must be a string (was a number)")).toBe(
			"Must be a string"
		)
	})
})

describe("plainIssues", () => {
	test("maps each issue to a plain message", () => {
		expect(
			plainIssues(
				[
					{
						message: "_cpassword must be non-empty",
						path: ["_cpassword"],
					},
					{ message: "Passwords do not match", path: [] },
				],
				"Confirm password"
			)
		).toEqual([
			{ message: "Confirm password is required" },
			{ message: "Passwords do not match" },
		])
	})

	test("returns no messages for no issues", () => {
		expect(plainIssues(undefined)).toEqual([])
	})
})

describe("successOf", () => {
	test("returns a success message", () => {
		expect(successOf({ success: "Saved" })).toBe("Saved")
	})

	test("ignores results that aren't a success message", () => {
		expect(successOf(undefined)).toBeUndefined()
		expect(successOf(null)).toBeUndefined()
		expect(successOf("Saved")).toBeUndefined()
		expect(successOf({})).toBeUndefined()
		expect(successOf({ success: 1 })).toBeUndefined()
		expect(successOf({ msg: "Saved" })).toBeUndefined()
	})
})
