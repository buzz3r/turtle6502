// Types for the Emscripten modules built by scripts/build-cc65.sh, and a helper
// that runs one tool invocation in a fresh module instance.

export interface EmscriptenFS {
  mkdir(path: string): void
  chdir(path: string): void
  writeFile(path: string, data: string | Uint8Array): void
  readFile(path: string): Uint8Array
}

export interface EmscriptenModule {
  FS: EmscriptenFS
  callMain(args: string[]): number
}

export interface EmscriptenOptions {
  print?: (text: string) => void
  printErr?: (text: string) => void
}

export type EmscriptenFactory = (options?: EmscriptenOptions) => Promise<EmscriptenModule>

export interface ToolRun {
  status: number
  /** stdout and stderr, interleaved. */
  output: string
  /** Requested output files that exist after the run. */
  files: Record<string, Uint8Array>
}

/**
 * Run a command line tool once. Each run gets a fresh instance, because the
 * cc65 tools keep global state and are written to run main() only once.
 */
export async function runTool(
  factory: EmscriptenFactory,
  args: string[],
  inputs: Record<string, string | Uint8Array>,
  outputs: string[],
): Promise<ToolRun> {
  const lines: string[] = []
  const mod = await factory({ print: (s) => lines.push(s), printErr: (s) => lines.push(s) })
  mod.FS.mkdir('/work')
  mod.FS.chdir('/work')
  for (const [name, data] of Object.entries(inputs)) mod.FS.writeFile(name, data)

  let status: number
  try {
    status = mod.callMain(args)
  } catch (e) {
    // exit() inside the tool surfaces as an ExitStatus exception.
    if (e && typeof e === 'object' && 'status' in e && typeof e.status === 'number') status = e.status
    else throw e
  }

  const files: Record<string, Uint8Array> = {}
  for (const name of outputs) {
    try {
      files[name] = mod.FS.readFile(name)
    } catch {
      // not produced
    }
  }
  return { status, output: lines.join('\n'), files }
}
