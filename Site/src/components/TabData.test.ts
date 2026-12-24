import { expect, test } from "bun:test"
import tabData, { tabNavItems } from "./TabData.ts"

const url = "https://example.org/page?tab=B"
const tabs = ["A", "B", "C", "D"]

test("the tab in the URL is open, or the first when it is not one of the tabs", () => {
	expect(tabData(url, tabs).currentTab).toBe("B")
	expect(tabData(url, ["A", "C"]).currentTab).toBe("A")
})

test("tabs keep their own icons when others are grouped", () => {
	const groups = [{ name: "Group", tabs: ["B", "C"] }]
	const icons = ["fa-a", "fa-b", "fa-c", "fa-d"]
	expect(tabNavItems(tabData(url, tabs, icons, "tab", groups))).toEqual([
		{ icon: "fa-a", tab: "A", type: "tab" },
		{ name: "Group", tabs: ["B", "C"], type: "group" },
		{ icon: "fa-d", tab: "D", type: "tab" },
	])
})

test("a group which is also a tab is shown once", () => {
	const groups = [{ name: "A", tabs: ["C", "D"] }]
	expect(tabNavItems(tabData(url, tabs, undefined, "tab", groups))).toEqual([
		{ name: "A", tabs: ["C", "D"], type: "group" },
		{ icon: undefined, tab: "B", type: "tab" },
	])
})
