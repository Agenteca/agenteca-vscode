import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * What was installed at the last reading of the lists, as `apm.lock.yaml` tells it. A change made elsewhere
 * (`ahub` in a terminal, an AI assistant, another git branch) differs from it; what is already shown does not.
 */
export class LockReading {
  private known: string | undefined;

  constructor(private readonly folder: () => string | undefined) {}

  private content(): string | undefined {
    const folder = this.folder();
    try {
      return folder && readFileSync(path.join(folder, 'apm.lock.yaml'), 'utf8');
    } catch {
      return undefined;
    }
  }

  /** The lists are about to be read. */
  reading(): void {
    this.known = this.content();
  }

  /** Whether the file differs from what was read. Each change is told once. */
  changed(): boolean {
    const now = this.content();
    if (now === this.known) return false;
    this.known = now;
    return true;
  }
}
