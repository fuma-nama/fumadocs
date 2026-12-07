import type { Processor, Transformer } from 'unified';
import type { Heading, Nodes, Root } from 'mdast';
import { readHeading, walk } from './utils';
import { groupSteps, stepHook } from '../../../shared/steps';

export interface RemarkStepsOptions {
  /**
   * Class name for steps container
   *
   * @defaultValue fd-steps
   */
  steps?: string;

  /**
   * Class name for step container
   *
   * @defaultValue fd-step
   */
  step?: string;
}

/**
 * Convert headings in the format of `1. Hello World` into steps.
 */
export function remarkSteps(
  this: Processor,
  { steps = 'fd-steps', step = 'fd-step' }: RemarkStepsOptions = {},
): Transformer<Root, Root> {
  (this.data().headingHooks ??= []).push(stepHook);
  return (tree, file) => {
    walk<Nodes>(tree, (parent) => {
      if (!('children' in parent) || parent.type === 'heading') return 'skip';

      const children = groupSteps<Nodes>(parent.children, {
        steps,
        step,
        set(node, key, value) {
          (node as unknown as Record<string, unknown>)[key] = value;
        },
        read: (heading) => readHeading(heading as Heading, this, file).properties,
      });
      if (children) parent.children = children as typeof parent.children;
    });
  };
}
