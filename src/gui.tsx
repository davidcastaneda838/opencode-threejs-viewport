import { Plugin } from "@opencode/plugin/gui"
import { definition } from "./gui/definition"
import { setup } from "./gui/window"
import { main } from "./gui/main"

/**
 * The `./gui-experimental` entry. Both processes evaluate this file, so each
 * setup's code stays inside its own function.
 */
export default Plugin.define({ ...definition, setup, main })
