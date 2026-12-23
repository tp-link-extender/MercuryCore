// Fun Unicode art 'logo', inspired by HybridOS

import { colours } from "./colours.ts"

const { blue, green, magenta } = colours
const logo = `
  ██▙    ▟██ ${blue("Started")}
  ███▙  ▟███ ▟████▙ ▗████▛▗█████▌██   ██ ▟████▙▝█▙    ▗█▛
  ██▝█▙▟█▘██▐█▌  ▐█▌██▘   ██▘    ██   ██▐█▛     ▝█▙  ▗█▛
  ██ ▝██▘ ██▐█████▛ ██    ██     ██   ██▐█▌      ▝█▙▗█▛
  ██      ██▐█▌     ██    ██▖    ██▖ ▗██▐█▌       ▝██▛
  ▛▀      ▜█ ▜████▛ ██    ▝█████▙▝█████▘▐█▌       ▗█▛
  ▗██████▛                                       ▗█▛
  ██▘    ▗█████▖ ▟████▛▗█████▖                  ▗█▛
  ██     ██   ██▐█▛    ██   ██ ${blue("Self-hostable MMO")}
  ██     ██   ██▐█▌    ██████▘ ${blue("game creation platform:")}
  ██▖    ██   ██▐█▌    ██      ${green("Build-your-own-Roblox")}
  ▝█████▙▝█████▘▐█▌    ▝█████▘
`

let done = false

const showLogo = () => {
	if (done) return
	done = true
	console.log(magenta(logo))
}

export default showLogo
