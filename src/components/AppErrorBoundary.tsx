import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message?: string;
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Waskita UI error:", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <main className="mx-auto flex min-h-screen max-w-xl items-center justify-center px-4 py-12">
        <section className="w-full rounded-3xl border border-zinc-200/90 bg-layer-1/95 p-4 shadow-elev-1 backdrop-blur-md dark:border-zinc-800/90">
          <div className="flex items-center gap-2 text-risk-high">
            <AlertTriangle className="size-5 shrink-0 stroke-[1.5]" />
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Waskita encountered a rendering error
            </h1>
          </div>
          <p className="mt-4 max-w-[60ch] break-words text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {this.state.message || "Unexpected client state occurred. Reload to recover safely."}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-zinc-50 shadow-elev-2 transition-transform duration-75 hover:bg-zinc-800 active:scale-[0.98] dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            <RotateCcw className="size-4 stroke-[1.5]" />
            Reload Waskita
          </button>
        </section>
      </main>
    );
  }
}
