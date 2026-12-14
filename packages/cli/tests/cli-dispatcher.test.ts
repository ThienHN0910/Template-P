import { describe, expect, it, vi } from 'vitest';
import { dispatchCli, CliError } from '../src/cli-dispatcher.js';

function makeSilentOutput() {
  return {
    intro: vi.fn(),
    outro: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    note: vi.fn(),
    line: vi.fn(),
    clear: vi.fn(),
  };
}

describe('CLI Dispatcher seam', () => {
  it('throws CliError instead of exiting when --preset is combined with selection flags', async () => {
    const out = makeSilentOutput();
    await expect(
      dispatchCli(['node', 'create-template', 'my-app', '--preset', 'dotnet-clean-vue', '--backend', 'dotnet'], {
        output: out,
      }),
    ).rejects.toThrow(CliError);
  });

  it('throws CliError when --force is passed without --ai-context', async () => {
    const out = makeSilentOutput();
    await expect(
      dispatchCli(['node', 'create-template', 'my-app', '--force'], { output: out }),
    ).rejects.toThrow(/--force is only supported together with --ai-context/);
  });

  it('throws CliError when --ai-context is combined with a project name', async () => {
    const out = makeSilentOutput();
    await expect(
      dispatchCli(['node', 'create-template', 'my-app', '--ai-context'], { output: out }),
    ).rejects.toThrow(/Cannot combine --ai-context/);
  });

  it('plans node selection with fastify-clean default matching live execution', async () => {
    const out = makeSilentOutput();
    const result = await dispatchCli(
      ['node', 'create-template', 'my-app', '--dry-run', '--backend', 'node', '--frontend', 'vue3'],
      { output: out },
    );
    expect(result.action).toBe('dry-run');
    expect(result.plan?.plannedCapabilities).toContain('backend/fastify');
  });

  it('routes --preset through injected scaffoldStack without touching disk', async () => {
    const out = makeSilentOutput();
    const scaffoldPreset = vi.fn().mockResolvedValue(undefined);
    const result = await dispatchCli(
      ['node', 'create-template', 'my-app', '--preset', 'dotnet-clean-vue', '--no-ai'],
      {
        cwd: 'E:/tmp/test-cwd',
        output: out,
        assertTargetAvailable: vi.fn(),
        scaffoldPreset,
      },
    );

    expect(result.action).toBe('preset');
    expect(scaffoldPreset).toHaveBeenCalledTimes(1);
    const [config, , opts] = scaffoldPreset.mock.calls[0];
    expect(config.project.name).toBe('my-app');
    expect(opts).toEqual({ aiContext: false });
  });

  it('omits AI files in --dry-run --no-ai and rejects --ci on legacy or experimental flows', async () => {
    const out = makeSilentOutput();
    const dryNoAi = await dispatchCli(
      ['node', 'create-template', 'my-app', '--preset', 'dotnet-clean-react', '--dry-run', '--no-ai'],
      { output: out },
    );
    expect(dryNoAi.plan?.filesToCreate).not.toContain('AGENTS.md');

    await expect(
      dispatchCli(['node', 'create-template', 'my-app', '--ci', 'gitlab', '--yes'], { output: out }),
    ).rejects.toThrow(/Golden preset/i);

    await expect(
      dispatchCli(
        ['node', 'create-template', 'my-app', '--preset', 'node-fastify-clean-vue', '--ci', 'gitlab'],
        { output: out },
      ),
    ).rejects.toThrow(/Golden presets/i);
  });
});
