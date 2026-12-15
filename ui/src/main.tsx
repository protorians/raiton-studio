import {StrictMode} from "react"
import {createRoot} from "react-dom/client"
import {App} from "./app.tsx"
import "./styles.css"
import "./components/arc/foundation.css"
import "./components/arc/arc-theme.css"

const container = document.getElementById("root")
if (!container) throw new Error("Missing #root element")

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// The static splash in index.html covers the bundle download; React takes over with the
// animated splash on its first frame, so the static one can be removed without a flash.
// Two frames leave room for React's concurrent initial render to commit underneath.
const bootSplash = document.getElementById("boot-splash")
if (bootSplash) {
  requestAnimationFrame(() => requestAnimationFrame(() => bootSplash.remove()))
}
