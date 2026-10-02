import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseTemplate: string;
  }
}

// Build a disposable schema from the committed migrations once per test run.
// Tests must never depend on, copy, or modify the developer's database.
export default function setup(project: TestProject) {
  const directory = mkdtempSync(join(tmpdir(), 'finance-global-model-tests-'));
  const template = join(directory, 'template.db');

  try {
    execFileSync(process.execPath, [resolve('node_modules/prisma/build/index.js'), 'migrate', 'deploy'], {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: `file:${template.replaceAll('\\', '/')}` },
      stdio: 'pipe',
    });
    project.provide('databaseTemplate', template);
  } catch (error) {
    rmSync(directory, { recursive: true, force: true });
    throw error;
  }

  return () => rmSync(directory, { recursive: true, force: true });
}
