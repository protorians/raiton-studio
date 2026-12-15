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
