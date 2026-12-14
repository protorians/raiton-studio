import {Component, type ReactNode} from "react"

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
        <section role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
          {this.props.message}
        </section>
      )
    }
    return this.props.children
  }
}
