import {cleanup} from "@testing-library/react"
import {afterEach} from "vitest"

// happy-dom exposes a partial Web Animations API. Motion detects it and drives its
// native path, whose finish/cancel events are incomplete there. Removing it keeps
// Motion on its JavaScript driver inside tests.
if (typeof Element !== "undefined") {
  delete (Element.prototype as {animate?: unknown}).animate
}

afterEach(() => {
  cleanup()
})
