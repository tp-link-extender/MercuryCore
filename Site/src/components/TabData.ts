export interface TabNavigation {
	currentTab: string
	groups?: { name: string; tabs: string[] }[]
	icons?: string[]
	name: string
	num: number
	tabs: string[]
	url: string
}

export const activeTab = (tabs: string[], requested: string | null): string =>
	requested && tabs.includes(requested) ? requested : tabs[0]

/** Creates tab data for links whose active tab is selected by the server. */
export const linkedTabData = (
	url: string,
	tabs: string[],
	currentTab: string,
	name = "tab"
): TabNavigation => ({
	currentTab,
	name,
	num: 0,
	tabs,
	url,
})

/**
 * Creates an object to provide data to the TabNav and Tab components.
 * @param url The current URL, usually obtained by `data.url`
 * @param tabs An array of tab names
 * @param icons An array of icon classes, corresponding to the tabs
 * @param name The name of the query parameter to use for the tab
 * @param groups Tabs to group under a dropdown tab, whose trigger
 * shows up in place of the first tab in each group
 * @returns An object to provide data to the TabNav and Tab components
 * @example
 * let tabData = TabData(url, ["tab1", "tab2"], ["fa-user", "fa-gem"])
 * @example
 * let tabData = TabData(url, ["tab1", "tab2", "tab3"], undefined, "tab", [
 *     { name: "Extras", tabs: ["tab2", "tab3"] },
 * ])
 */
const tabData = (
	url: string,
	tabs: string[],
	icons?: string[],
	name = "tab",
	groups?: TabNavigation["groups"]
): TabNavigation => ({
	...linkedTabData(
		url,
		tabs,
		activeTab(tabs, new URL(url).searchParams.get(name || "tab")),
		name
	),
	groups,
	icons,
})

export default tabData
