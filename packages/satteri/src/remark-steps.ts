import { defineMdastPlugin } from 'satteri';
import type { MdastNode, PluginFactoryContext } from 'satteri';
import { groupSteps, stepHook } from '../../shared/steps';
import { listParent } from '../../shared/show';
import { readHeading } from './utils';

export interface RemarkStepsOptions {
  steps?: string;
  step?: string;
}

type Parent = Extract<MdastNode, { children: MdastNode[] }>;

export function remarkSteps({ steps = 'fd-steps', step = 'fd-step' }: RemarkStepsOptions = {}) {
  // the `heading` visitor only collects parents (the Set dedupes sibling
  // visits by identity), and the `after` hook processes each one exactly once
  return (factory: PluginFactoryContext) => {
    const parents = new Set<Parent>();
    (factory.data.headingHooks ??= []).push(stepHook);

    return defineMdastPlugin({
      name: 'remark-steps',
      heading(node, ctx) {
        // only the parents of steps: reading the children of a parent has a cost
        if (readHeading(node, ctx).properties['data-fd-step'] !== true) return;
        const parent = listParent<MdastNode>(node, ctx);
        if (parent && 'children' in parent) parents.add(parent);
      },
      after(_root, ctx) {
        for (const parent of parents) {
          const children = groupSteps<MdastNode>(parent.children, {
            steps,
            step,
            set: (node, key, value) => ctx.setProperty(node, key as never, value as never),
            read: (heading) => readHeading(heading, ctx).properties,
          });
          if (children) ctx.setProperty(parent, 'children', children as never);
        }
      },
    });
  };
}
