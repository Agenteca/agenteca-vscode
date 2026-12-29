import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * What was installed when a list or a page last read it, as `apm.lock.yaml` tells it. A change made elsewhere
 * (`ahub` in a terminal, an AI assistant, another git branch) differs from it; what is already shown does not.
 * Whoever sees the change first, the lists or a page, tells the others.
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

  /** Whether the file differs from what was read. To be asked right before reading; each change is told once. */
  changed(): boolean {
    const now = this.content();
    if (now === this.known) return false;
    this.known = now;
    return true;
  }
}
