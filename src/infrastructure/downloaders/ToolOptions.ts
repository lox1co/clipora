/** Opciones compartidas por los adaptadores de herramientas de descarga. */
export interface ToolOptions {
  binary: string;
  cookiesPath?: string | undefined;
  proxyUrl?: string | undefined;
  timeoutMs: number;
  extraArgs?: string[];
}

export const splitArgs = (s: string | undefined): string[] => (s ? s.split(/\s+/).filter(Boolean) : []);
