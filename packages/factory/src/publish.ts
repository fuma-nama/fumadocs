import fs from 'node:fs/promises';
import { github, StaleHeadError } from './github';
import { defuse } from './markdown';
import { formatResult, type Platform, publish } from './platform';
import { preparedTaskSchema, resultSchema } from './task';

/** the `publish` command, with what it prints */
export async function publishResult(
  task: unknown,
  input: unknown,
  platforms: Platform[],
): Promise<string> {
  const result = resultSchema.parse(input);
  const { url = 'Nothing was published.' } = await publish(
    preparedTaskSchema.parse(task),
    result,
    platforms,
  );
  return `# ${defuse(result.title)}\n\n${url}\n\n${defuse(formatResult(result))}`;
}

// the build has this file with all of its packages inside, for a CI job that can write and so installs nothing
if (import.meta.main) {
  const [task, result] = process.argv.slice(2);
  const read = async (file: string): Promise<unknown> =>
    JSON.parse(await fs.readFile(file, 'utf8'));
  try {
    console.log(await publishResult(await read(task), await read(result), [github()]));
  } catch (error) {
    if (!(error instanceof StaleHeadError)) throw error;
    console.error(error.message);
    process.exitCode = 75;
  }
}
