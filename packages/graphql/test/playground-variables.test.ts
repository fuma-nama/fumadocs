import { buildSchema, graphql } from 'graphql';
import { expect, test } from 'vitest';
import { syncOperationVariables } from '@/playground/variables';

test('uses a hand-written variable default after clearing the form value', async () => {
  const schema = buildSchema('type Query { products(limit: Int = 10): Int }');
  const source = 'query Products($limit: Int = 3) { products(limit: $limit) }';
  const field = schema.getQueryType()!.getFields().products;
  const rootValue = { products: ({ limit }: { limit: number }) => limit };
  const withFormValue = syncOperationVariables(source, field, () => true, { prune: true });
  const afterClearing = syncOperationVariables(withFormValue, field, () => false, { prune: true });

  await expect(
    graphql({ schema, source: withFormValue, rootValue, variableValues: { limit: 5 } }),
  ).resolves.toEqual({ data: { products: 5 } });
  await expect(graphql({ schema, source: afterClearing, rootValue })).resolves.toEqual({
    data: { products: 3 },
  });
});
