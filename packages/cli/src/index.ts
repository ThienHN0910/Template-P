import * as p from '@clack/prompts';
import pc from 'picocolors';
import { CliError, dispatchCli } from './cli-dispatcher.js';

export async function run(argv: string[] = process.argv): Promise<void> {
  process.on('SIGINT', () => {
    p.cancel(pc.yellow('Operation cancelled by user.'));
    process.exit(130);
  });

  await dispatchCli(argv);
}

run().catch((err: unknown) => {
  console.error(pc.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
  if (process.env.CREATE_TEMPLATE_DEBUG) {
    console.error(err);
  }
  const exitCode = err instanceof CliError ? err.exitCode : 1;
  process.exit(exitCode);
});
