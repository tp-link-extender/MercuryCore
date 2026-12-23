import { styleText } from "node:util"

type Colour = "blue" | "gray" | "green" | "magenta" | "red" | "yellow"

const colour =
	(name: Colour) =>
	(text: string): string =>
		styleText(name, text)

/** Colours text for the console. The text stays plain if the output is not a terminal, or if NO_COLOR is set. */
export const colours = Object.freeze({
	blue: colour("blue"),
	gray: colour("gray"),
	green: colour("green"),
	magenta: colour("magenta"),
	red: colour("red"),
	yellow: colour("yellow"),
})
