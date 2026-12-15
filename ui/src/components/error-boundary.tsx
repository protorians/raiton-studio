import {Component, type ReactNode} from "react"
import {Alert, AlertDescription} from "./ui/alert.tsx"

interface Props {
  children: ReactNode
  message: string
}

interface State {
  failed: boolean
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {failed: false}

  static getDerivedStateFromError(): State {
    return {failed: true}
  }

  render() {
    if (this.state.failed) {
      return (
        <Alert variant="destructive">
          <AlertDescription>{this.props.message}</AlertDescription>
        </Alert>
      )
    }
    return this.props.children
  }
}
